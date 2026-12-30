"""Remix the bundled clips or cut a local anime source into ten editable segments."""

import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

MEDIA = Path(__file__).resolve().parents[2] / "seed" / "media"
SOURCES = ["score", "coast", "flyby", "pip", "hatch", "propeller"]
# The hatch recording has ~160 ms of leading silence. Its transient lands on the drop.
DEFAULT_LATCH = 19.17
SOURCE_SHA = "24d959c0094a197aa6680103de0c359b91f7b00bba75f1264ce15d088f913570"
# Raw start, exclusive end, target frame count. Omit the fused wing insert.
EDIT = [
    [0, 8, 24],
    [8, 52, 60],
    [80, 152, 84],
    [152, 224, 84],
    [224, 296, 72],
    [296, 368, 84],
    [368, 440, 72],
    [440, 515, 84],
    [515, 587, 72],
    [587, 657, 84],
]
GRAPH = """
[0:a]afade=t=in:d=0.08,afade=t=out:st=28.9:d=1.1,
volume='1-0.35*clip((t-0.4)/0.65,0,1)*clip((9.5-t)/6,0,1)-0.33*clip((t-23)/0.55,0,1)*clip((28-t)/2.8,0,1)':eval=frame[score];
[1:a]volume=-8dB,afade=t=in:d=0.6,afade=t=out:st=27:d=3[coast];
[2:a]lowpass=f=2400,asplit=2[p1][p2];
[p1]atrim=start=1.2:end=5.8,asetpts=PTS-STARTPTS,volume=-3dB,afade=t=in:d=1.1,afade=t=out:st=2.2:d=2.35[p1a];
[p2]atrim=end=6.0,volume=-3dB,afade=t=in:d=2.5,afade=t=out:st=4.5:d=1.45,adelay=20800:all=1[p2a];
[5:a]aresample=48000,highpass=f=50,equalizer=f=235:t=q:w=1.3:g=2,equalizer=f=980:t=q:w=1.1:g=2,asplit=3[near][bank][return];
[near]atrim=start=5.1:end=12,asetpts=PTS-STARTPTS,volume=1dB,
afade=t=in:d=0.65,afade=t=out:st=2.85:d=4,adelay=560:all=1[first];
[bank]atrim=end=4.8,asetrate=45840,aresample=48000,volume=-2dB,
afade=t=in:d=1.5,afade=t=out:st=2:d=2.95,pan=stereo|c0=0.73*c0|c1=c1,adelay=4930:all=1[leave];
[return]atrim=start=5.4,asetpts=PTS-STARTPTS,asetrate=45120,aresample=48000,volume=0dB,
afade=t=in:d=0.98,afade=t=out:st=2.15:d=4.6,
aeval='val(0)*(1-0.44*clip((t-1.1)/2,0,1))|val(1)*(0.59+0.41*clip(t/2.2,0,1))':c=stereo,adelay=22860:all=1[home];
[3:a]asplit=3[b1][b2][b3];
[b1]volume=-5dB,adelay=3540:all=1[b1a];
[b2]volume=-6dB,atrim=end=3.55,afade=t=out:st=3.28:d=0.27,adelay=14150:all=1[b2a];
[b3]volume=-12dB,atrim=end=2.9,afade=t=out:st=2.15:d=0.7,adelay=26100:all=1[b3a];
[4:a]volume=-1dB,adelay={latch}:all=1[hatch];
[score][coast][p1a][p2a][b1a][b2a][b3a][hatch][first][leave][home]amix=inputs=11:normalize=0:duration=first,
volume=1.5dB,alimiter=limit=0.83:level=0:latency=1,atrim=duration=30,asetpts=PTS-STARTPTS[out]
""".strip()


def run(*args):
    subprocess.run(["ffmpeg", "-y", "-nostdin", "-v", "error", *map(str, args)], check=True)


def mix(output, latch):
    inputs = [
        arg
        for name in SOURCES
        for arg in ("-i", MEDIA / ("audio-pip.mp3" if name == "pip" else f"audio-{name}.m4a"))
    ]
    run(
        *inputs,
        "-filter_complex",
        GRAPH.format(latch=round((latch - 0.16) * 1000)),
        "-map",
        "[out]",
        "-ar",
        48000,
        "-c:a",
        "aac",
        "-b:a",
        "224k",
        "-movflags",
        "+faststart",
        "-map_metadata",
        -1,
        output / "mix.m4a",
    )


def intervals(source, cuts, original=False):
    if not source.is_file():
        raise ValueError("Expected a local video file")
    result = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-protocol_whitelist",
            "file",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height,nb_frames,duration,avg_frame_rate",
            "-of",
            "json",
            source,
        ]
    )
    streams = json.loads(result)["streams"]
    if not streams or (streams[0]["width"], streams[0]["height"]) not in ((1920, 1080), (1912, 1080)):
        raise ValueError("Expected a landscape 1920 × 1080 source")
    clip = streams[0]
    frames = int(clip.get("nb_frames", 0))
    if original:
        if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_SHA:
            raise ValueError("The source differs from the original take. Omit --original and set --cuts")
        return EDIT
    if cuts:
        marks = [int(s) for s in cuts.split(",")]
    else:
        if not 28 <= float(clip.get("duration", 0)) <= 32:
            raise ValueError("Expected about 30 seconds, or specify --cuts")
        marks = [round(i * frames / 10) for i in range(11)]
    if len(marks) != 11 or marks[0] < 0 or marks[-1] > frames or any(b <= a for a, b in zip(marks, marks[1:])):
        raise ValueError("Use eleven increasing frame boundaries within the source")
    return [(a, b, 72) for a, b in zip(marks, marks[1:])]


def shots(source, output, bounds):
    # Use presentation-frame indices. Never generate an in-between frame by
    # morphing. The whole short stays 720 frames, including after a head trim.
    for n, (first, last, count) in enumerate(bounds, 1):
        timeline = (
            f"trim=start_frame={first}:end_frame={last},settb=AVTB,"
            f"setpts=N*{count}/(24*{last - first}*TB),fps=24:round=near,"
            f"tpad=stop_mode=clone:stop_duration=0.125,trim=end_frame={count},"
            "scale=1920:-2:flags=lanczos,crop=1920:1080,setsar=1,format=yuv420p"
        )
        run(
            "-protocol_whitelist",
            "file",
            "-threads",
            4,
            "-i",
            source,
            "-map",
            "0:v:0",
            "-an",
            "-sn",
            "-dn",
            "-map_chapters",
            -1,
            "-map_metadata",
            -1,
            "-vf",
            timeline,
            "-frames:v",
            count,
            "-c:v",
            "libx264",
            "-preset",
            "slow",
            "-threads",
            6,
            "-crf",
            16,
            "-maxrate",
            "12M",
            "-bufsize",
            "16M",
            "-g",
            24,
            "-movflags",
            "+faststart",
            output / f"shot{n:02}.mp4",
        )


def assemble(output):
    playlist = output / "takes.txt"
    try:
        playlist.write_text("".join(f"file 'shot{n:02}.mp4'\n" for n in range(1, 11)), encoding="utf-8")
        run(
            "-f",
            "concat",
            "-safe",
            "1",
            "-i",
            playlist,
            "-i",
            output / "mix.m4a",
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            "-map_metadata",
            -1,
            output / "film.mp4",
        )
    finally:
        playlist.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="Write to a new or empty directory")
    route = parser.add_mutually_exclusive_group()
    route.add_argument("--source", type=Path, help="Use a local 1080p MP4 instead of the supplied clips")
    route.add_argument("--audio-only", action="store_true")
    parser.add_argument("--cuts", help="Optional 11 comma-separated frame boundaries, end exclusive")
    parser.add_argument(
        "--latch", type=float, default=DEFAULT_LATCH, help="Time of the latch transient in seconds"
    )
    parser.add_argument(
        "--original", action="store_true", help="Apply the published cuts to the verified original source"
    )
    args = parser.parse_args()
    if args.original and (args.cuts or not args.source):
        parser.error("--original needs --source and cannot be combined with --cuts")
    if args.cuts and not args.source:
        parser.error("--cuts needs --source")
    if not 0.16 <= args.latch < 30:
        parser.error("--latch must be between 0.16 and 30 seconds")
    if args.source:
        try:
            source = args.source.expanduser().resolve()
            bounds = intervals(source, args.cuts, args.original)
        except (ValueError, OSError, subprocess.CalledProcessError) as exc:
            parser.error(str(exc))
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        parser.error("Choose a new or empty output directory")
    mix(out, args.latch)
    if not args.audio_only:
        if args.source:
            shots(source, out, bounds)
        else:
            for i in range(1, 11):
                shutil.copyfile(MEDIA / f"shot{i:02}.mp4", out / f"shot{i:02}.mp4")
        assemble(out)


if __name__ == "__main__":
    main()
