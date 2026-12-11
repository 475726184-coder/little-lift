# Little Fridge · Google Flow（Veo）动画素材制作指南

当前 Little Fridge 已内置**零延迟、逐帧同步**的前端分层动画引擎（苹果唇侧双咬 + 固定果柄 + 前唇遮挡；牛奶杯沿支点倾杯 + 水平液面 + 空杯落桌），静音与离线均可完整观看。

如果后续希望在 **Google Flow（Veo）** 中生成与「数字电梯」一致的毛毡绘本风高清短片作为进阶演出层，建议严格按照以下固定机位规范制作：

## 一、通用约束词（防止背景与构图漂移）
- **首帧参考图**：`assets/rooms/characters/<animal>.png`（置于暖木餐桌场景中，保持角色位置居中且双脚落桌）
- **镜头约束**：`Fixed locked front camera, static warm picture-book dining room background, soft wool-felt stop-motion texture, no camera zoom or pan, no text, gentle 24fps animation.`

## 二、首轮两段核心样片（小熊）提示词

| 样片 | 建议时长 | Google Flow 提示词（直接复制） |
| :--- | :---: | :--- |
| **样片 A：小熊吃苹果** | 3 秒 | `Fixed locked front camera, warm wool-felt picture-book style. The cute teddy bear wearing a red-white striped party hat and teal bow tie takes two gentle crisp bites out of a glossy red apple held at its mouth, leaving neat crescent bite marks while the stem stays still, cheeks puffing softly as it chews, then swallows with a happy smile and gentle nod. Static cozy wooden dining table background, no text.` |
| **样片 B：小熊喝牛奶** | 3 秒 | `Fixed locked front camera, warm wool-felt picture-book style. The cute teddy bear lifts a clear glass of white milk to its lower lip, tilts the bottom of the glass gently upward twice as the milk level smoothly drops to empty, blinks naturally once while sipping, then sets the empty clear glass calmly back onto the wooden table with a warm smile. No shrinking cup, static background, no text.` |

## 三、后期扩展顺序建议
1. **同角色不同材质**：先补小熊吃软质食物（Banana / Strawberry）、颗粒食物（Blueberry）和吸管喝橙汁（Orange Juice）。
2. **同食物不同嘴型**：再按 `Duck（上下喙）→ Fox（鼻下嘴角）→ Panda / Rabbit → Frog（宽嘴弧线）` 顺序扩展。
