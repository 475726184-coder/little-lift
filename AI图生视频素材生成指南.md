# AI 图生视频（Image-to-Video）素材生成与接入指南

新版应用已经在 `assets/videos/` 预留了全自动视频检测与播放层。
只需用你手头的图生视频工具（如 **即梦 / 可灵 Kling / 海螺 MiniMax / Runway / Veo**），把 `assets/rooms/featured/` 里的 10 张原画作为**首帧（Start Frame）**生成 3~5 秒固定机位循环视频，导出为对应文件名放进 `assets/videos/` 文件夹即可自动生效（无需改任何代码）。

---

## 一、通用生成参数建议

- **输入首帧**：`assets/rooms/featured/<动物名>.jpg`（3:2 比例）
- **时长与分辨率**：3~5 秒，720p 或 1080p，静音无声（由前端统一触发配音与音效）
- **通用约束词（防止背景穿帮）**：`Fixed locked camera, static background, warm picture-book wool-felt animation, gentle looping motion, no text, no camera zoom or pan.`

---

## 二、10 个特色房间提示词清单

| 楼层 | 角色 | 首帧图 | 导出路径 | 推荐图生视频提示词（直接复制） |
| :--- | :--- | :--- | :--- | :--- |
| **3** | 小熊敲鼓 | `assets/rooms/featured/bear.jpg` | `assets/videos/bear.mp4` | `Fixed camera, static cozy room background. The cute teddy bear joyfully taps the red star drum rhythmically with its stick, ears wiggling slightly, gentle drum skin bounce. Seamless loop.` |
| **8** | 熊猫竹屋 | `assets/rooms/featured/panda.jpg` | `assets/videos/panda.mp4` | `Fixed camera, static bamboo cottage background. The baby panda happily munches on fresh green bamboo shoots, cheeks puffing and ears twitching gently. Seamless loop.` |
| **12** | 小猫滚球 | `assets/rooms/featured/cat.jpg` | `assets/videos/cat.mp4` | `Fixed camera, static sunlit room background. The cute orange tabby kitten gently bats and rolls the yarn ball back and forth on the green rug, tail swaying softly. Seamless loop.` |
| **16** | 小象吹泡泡 | `assets/rooms/featured/elephant.jpg` | `assets/videos/elephant.mp4` | `Fixed camera, static sunlit room background. The baby blue elephant lifts its trunk slightly and blows shimmering soap bubbles floating upward, ears flapping gently. Seamless loop.` |
| **24** | 小狗接球 | `assets/rooms/featured/dog.jpg` | `assets/videos/dog.mp4` | `Fixed camera, static sunny meadow background. The cute fluffy puppy wags its tail happily, perks its ears, and bounces excitedly ready to catch the red ball. Seamless loop.` |
| **32** | 松鼠摇铃 | `assets/rooms/featured/squirrel.jpg` | `assets/videos/squirrel.mp4` | `Fixed camera, static treehouse background. The cheerful red squirrel gently shakes the shiny golden handbell side to side, fluffy tail swaying softly. Seamless loop.` |
| **50** | 小鸟唱歌 | `assets/rooms/featured/bird.jpg` | `assets/videos/bird.mp4` | `Fixed camera, static apple orchard background. The plump blue songbird chirps happily on the branch, opening and closing its beak and fluttering its wing gently. Seamless loop.` |
| **66** | 小鸭浴室 | `assets/rooms/featured/duck.jpg` | `assets/videos/duck.mp4` | `Fixed camera, static tiled bathroom background. The happy yellow duckling splashes gently in the bubble bath, flapping both wings and kicking tiny webbed feet, bubbles shimmering. Seamless loop.` |
| **88** | 小狐狸看星星 | `assets/rooms/featured/fox.jpg` | `assets/videos/fox.mp4` | `Fixed camera, static attic background. The cozy little fox blinks warmly and tilts its head upward toward the night window while golden stars outside twinkle softly. Seamless loop.` |
| **100** | 屋顶花园 | `assets/rooms/featured/rabbit.jpg` | `assets/videos/rabbit.mp4` | `Fixed camera, static rooftop garden background. The fluffy white bunny tilts the blue watering can gently to sprinkle shimmering water drops onto the blooming daisies, ears swaying softly. Seamless loop.` |

---

## 三、如何接入到项目

1. 将导出的 `.mp4` 放入 `/Users/zhaowujun/Documents/幼儿英语学习项目/assets/videos/`（例如 `assets/videos/cat.mp4`）。
2. 打开 `assets/videos/manifest.json`，把已放入的视频文件名填入 `videos` 数组（例如 `{"videos": ["cat.mp4", "duck.mp4"]}`），前端即自动加载对应高清视频并保留可点按的计数热区。
3. 如希望在离线 PWA 里也能缓存这些视频，只需把文件名加到 `sw.js` 或部署后在平板上打开过对应楼层一次，Service Worker 会自动离线缓存。
4. **未放视频前也能玩**：当前前端会自动读取 `manifest.json`，未放视频时无缝使用本地高清原画 + 交互粒子/动作层保底。
