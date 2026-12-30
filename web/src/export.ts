import { tr } from './i18n'
import {
  Input,
  BlobSource,
  ALL_FORMATS,
  CanvasSink,
  CanvasSource,
  BufferTarget,
  Mp4OutputFormat,
  Output,
  AudioBufferSink,
  AudioBufferSource,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny'
import { type Project, type Asset, asFile, duration } from './model'
const width = 1280,
  height = 720,
  fps = 24,
  sr = 48000

// Render by timestamp, independent of display refresh rate, network speed or tab visibility.
export async function render(p: Project, signal: AbortSignal, progress: (n: number) => void, trackOffset = 0) {
  const total = Math.round(duration(p.clips) * fps)
  if (!total) throw Error(tr('先放入片段'))
  const assert = () => {
    if (signal.aborted) throw new DOMException(tr('已取消'), 'AbortError')
  }
  const inputs = new Map<string, Input>()
  const video = { width, height, frameRate: fps, bitrate: 4_200_000 }
  const audio = { sampleRate: sr, numberOfChannels: 2, bitrate: 160000 }
  const byId = (id: string) => p.assets.find((a) => a.id === id)!
  async function input(a: Asset) {
    const old = inputs.get(a.id)
    if (old) return old
    const media = new Input({ source: new BlobSource(await asFile(a)), formats: ALL_FORMATS })
    inputs.set(a.id, media)
    return media
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })!
  let output: Output<Mp4OutputFormat | WebMOutputFormat, BufferTarget> | undefined
  try {
    const spans: { a: Asset; at: number; start: number; count: number; muted: boolean }[] = []
    let cursor = 0
    for (const c of p.clips) {
      const a = byId(c.asset)
      const at = Math.round(cursor * fps)
      cursor += c.end - c.start
      if (Math.round(cursor * fps) > at)
        spans.push({ a, at, start: c.start, count: Math.round(cursor * fps) - at, muted: c.muted })
    }
    assert()
    const srcs = spans.filter((x) => !x.muted && x.a.kind === 'video').map((x) => ({ ...x, gain: 1 }))
    if (p.track && p.gain > 0)
      srcs.push({ a: byId(p.track), start: trackOffset, at: 0, count: total, muted: false, gain: p.gain })
    const mixer = new OfflineAudioContext(2, Math.round((total / fps) * sr), sr)
    let hasAudio = false
    for (const spec of srcs) {
      assert()
      // The demo proxies are silent and have their own separately timed mix.
      if (spec.a.kind === 'video' && spec.a.demo) continue
      const track = await (await input(spec.a)).getPrimaryAudioTrack()
      if (!track) continue
      if (!(await track.canDecode()))
        throw Error(tr('此浏览器无法解码「') + spec.a.name + tr('」的音轨。请先转成 AAC 或 MP3。'))
      const gain = mixer.createGain()
      gain.gain.value = spec.gain
      gain.connect(mixer.destination)
      const sink = new AudioBufferSink(track)
      const begin = spec.start + Math.max(0, await track.getFirstTimestamp()),
        end = begin + spec.count / fps
      for await (const part of sink.buffers(begin, end)) {
        assert()
        const first = Math.max(begin, part.timestamp)
        const length = Math.min(end, part.timestamp + part.buffer.duration) - first
        if (length <= 0) continue
        const node = mixer.createBufferSource()
        node.buffer = part.buffer
        node.connect(gain)
        node.start(spec.at / fps + first - begin, first - part.timestamp, length)
        hasAudio = true
      }
    }
    const mp4 = (await canEncodeVideo('avc', video)) && (!hasAudio || (await canEncodeAudio('aac', audio)))
    if (!mp4 && (!(await canEncodeVideo('vp9', video)) || (hasAudio && !(await canEncodeAudio('opus', audio)))))
      throw Error(tr('当前浏览器缺少可用的本地视频编码器。请在新版 Chrome 或 Edge 打开项目备份后导出。'))
    const mix = hasAudio ? await mixer.startRendering() : undefined
    if (mix) {
      let peak = 1
      for (let channel = 0; channel < mix.numberOfChannels; channel++) {
        const samples = mix.getChannelData(channel)
        for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
      }
      if (peak > 1)
        for (let channel = 0; channel < mix.numberOfChannels; channel++) {
          const samples = mix.getChannelData(channel)
          for (let i = 0; i < samples.length; i++) samples[i] *= 0.965 / peak
        }
    }
    const dest = new BufferTarget()
    output = new Output({
      target: dest,
      format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    })
    const frames = new CanvasSource(canvas, {
      codec: mp4 ? 'avc' : 'vp9',
      bitrate: video.bitrate,
      keyFrameInterval: 1,
    })
    output.addVideoTrack(frames, { frameRate: fps })
    const sound = mix
      ? new AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', bitrate: audio.bitrate })
      : undefined
    if (sound) output.addAudioTrack(sound)
    await output.start()
    assert()
    const audioWork = (async () => {
      if (sound && mix) {
        await sound.add(mix)
        sound.close()
      }
    })()
    audioWork.catch(() => {})
    async function push(n: number) {
      assert()
      await frames.add(n / fps, 1 / fps)
      if (n % 4 === 0) progress(Math.round(5 + (92 * (n + 1)) / total))
    }
    const clear = () => {
      ctx.fillStyle = '#0b0c0e'
      ctx.fillRect(0, 0, width, height)
    }
    for (const { a, start, count, at } of spans) {
      assert()
      clear()
      if (a.kind === 'image') {
        const bitmap = await createImageBitmap(await asFile(a))
        const scale = Math.min(width / bitmap.width, height / bitmap.height)
        const w = bitmap.width * scale,
          h = bitmap.height * scale
        ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h)
        bitmap.close()
        for (let n = 0; n < count; n++) await push(at + n)
      } else {
        const track = await (await input(a)).getPrimaryVideoTrack()
        if (!track || !(await track.canDecode()))
          throw Error(tr('当前浏览器无法解码「') + a.name + tr('」。请尝试 H.264 视频。'))
        const source = new CanvasSink(track, { width, height, fit: 'contain', poolSize: 2 })
        const first = Math.max(0, await track.getFirstTimestamp())
        const stamps = Array.from({ length: count }, (_, i) => first + start + i / fps + 0.00001)
        let n = 0
        for await (const part of source.canvasesAtTimestamps(stamps)) {
          if (!part && !n) throw Error(tr('无法读取首帧，请检查「') + a.name + tr('」的入点。'))
          if (part) {
            clear()
            ctx.drawImage(part.canvas, 0, 0, width, height)
          }
          await push(at + n++)
        }
        if (n !== count) throw Error(tr('视频解码未完成'))
      }
    }
    frames.close()
    await audioWork
    assert()
    await output.finalize()
    progress(100)
    const ext = mp4 ? 'mp4' : 'webm'
    return { file: new Blob([dest.buffer!], { type: 'video/' + ext }), ext }
  } catch (e) {
    if (output) await output.cancel().catch(() => {})
    throw e
  } finally {
    for (const source of inputs.values()) source.dispose()
  }
}
