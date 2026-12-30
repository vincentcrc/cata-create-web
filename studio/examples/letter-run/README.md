# 雾岛来信 · The Letter Run

[看 30 秒样片](../../seed/media/film.mp4) · [故事](../../seed/media/story.md) · [去程分镜](../../seed/media/board-a.md) · [回信分镜](../../seed/media/board-b.md) · [完整生成提示词](prompt.txt) · [声音设计](SOUND.md)

![阿岚把即将送出的信交给机械燕子皮普](../../seed/media/hero.png)

守塔人寄来的小齿轮让机械燕子皮普飞了起来。现在，皮普要把一封感谢信带到海的另一头。它和飞行员阿岚有个约定。灯塔闪两次，就说明信收到了。

## 在浏览器中试剪

1. 从首页打开「样片画布」，选择第三镜「并肩飞行」，查看水上飞机和机械燕子的参考图。
2. 打开「试剪」播放十段素材，调整片段顺序、出入点或音轨。试剪现有素材无需连接模型。
3. 在样片制作笔记中查看提示词和原画。使用外部模型重新制作时，请使用自己的账户，先检查上传范围和可用通道，核实报价后再决定是否生成。不同任务可能产生不同的镜头和动作。

## 输入顺序

| 引用 | 原画 | 用途 |
| --- | --- | --- |
| `@image1` | [relay.png](../../seed/media/relay.png) | 皮普双爪夹信，红蓝斜边与红色火漆 |
| `@image2` | [pip.png](../../seed/media/pip.png) | 青绿分片翼、黄铜镜圈和象牙白机身 |
| `@image3` | [lan.png](../../seed/media/lan.png) | 阿岚的深色短发、黄色围巾和琥珀色护目镜 |
| `@image4` | [kestrel.png](../../seed/media/kestrel.png) | 民用高翼水上飞机，橙白机身、横向青蓝线和纯色尾翼 |
| `@image5` | [island.png](../../seed/media/island.png) | 左侧灯塔、右侧红顶小屋与红邮筒 |

[主视觉](../../seed/media/hero.png)只作封面。画面里的信仍在阿岚手中，加入参考图容易多出一封信。[六张图的绘制说明](ART_DIRECTION.md)单独保存。信封只作为投递的实物出现，飞机的侧面、机翼和尾翼都不画标志。

## 模型与声音

| 设置 | 取值 |
| --- | --- |
| Higgsfield Anime Studio | `animation_studio_video` |
| Hand-Drawn Anime Film | `style = {"source":"higgsfield","id":"film"}` |
| 图片输入 | 五张参考图，按上表顺序。参考模式为 16∶9 |
| 时长与输出 | 30 秒，1080p，24 fps，单条视频 |
| 声音 | `sound = false`。使用本项目配乐、海风、引擎掠过声、近场螺旋桨、发条和搭扣声 |
| 复用入口 | `use_unlim = true`。0 积分才允许确认，不自动改用积分 |

[十镜提示词](prompt.txt)记录了实际提交给 Anime Studio 的文字。平台会在内部编排镜头，实际画面以[成片](../../seed/media/film.mp4)为准。工作台内的十段素材来自同一条生成视频，使用同一条混音。剪辑时将 **Delivery — Final Mix** 设为 100%。[声音提示](SOUND.md)和[混音脚本](assemble.py)用于重新定位音效。

## 成片时间线

下单时选了 30 秒、1080p，原始视频实际为 27.375 秒、1912 × 1080，共 657 帧。剪去开头一段机翼与鸟翼粘连的画面，按动作分成十镜，等比放大并裁到 1920 × 1080，调整镜头节奏到 720 帧。搭扣声在 19.17 秒。两份分镜表标的是剪辑版时长，生成提示词保留提交时的计划。

## 本地重剪与混音

在仓库根目录运行，需要 Python 3、FFmpeg、FFprobe。每次选一个新的输出目录。以下命令不访问模型服务。

```sh
python3 -B studio/examples/letter-run/assemble.py --out .runtime/letter-run
python3 -B studio/examples/letter-run/assemble.py --audio-only --out .runtime/sound
```

也可用自己的无声 1080p 视频重新制作剪辑片段。先核对画面动作，再用 `--latch` 指定搭扣应该响起的秒数。

```sh
python3 -B studio/examples/letter-run/assemble.py --source my-film.mp4 --latch 19.17 --out .runtime/recut
```

若单独保存了此次 657 帧无声原文件，可用 `--source original.mp4 --original --out .runtime/original-cut` 复现取帧。仓库自带剪好的十段素材，默认命令直接使用它们。

## English

Pip, a little mechanical swallow, carries a thank-you letter to the keeper who helped repair him. Two blinks of the beacon mean “received.”

Use **Play → Prompt & references** to inspect the submitted [prompt](prompt.txt). The five images in order are Delivery, Pip, Lan, Kestrel and Gull Point. Kestrel is a plain civilian floatplane with a teal stripe and a solid teal fin. The cover shows Lan still holding the letter, so it stays out of the inputs.

You can edit the included clips without a model. If you choose to regenerate the animation, use your own provider account and review the assets, settings and price before confirming a request.

The footage comes from a single silent Higgsfield Anime Studio request for 30 seconds using Hand-Drawn Anime Film, 1080p, 24 fps and five reference images. The raw take was 27.375 s. We trimmed the wing artifact, adjusted the timings to 30 s and mixed at 24 fps. The editor includes ten silent clips, an original score, five effects and a stereo mix. Use the local commands above to rebuild the film, the sound alone or a cut from another source.
