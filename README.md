# Life Sprint · 刻意精进

用每日复盘驱动持续改进。

Life Sprint 把每天零散的好坏经历，逐步整理成你自己的经验、规律和行动原则。它不是替你做决定的“教练”，而是一套个人学习循环：

1. **Experience**：用文字或语音记录今天真实发生的事。
2. **Lesson**：AI 区分做得好的、需要改善的和观察到的规律。
3. **Pattern**：你确认保存后，相似内容累积次数并自动排名。
4. **Principle**：重复出现的模式进入每周回顾；只有你确认后才成为个人原则。

## 当前功能

- 手机优先的 Today、Patterns、Principles、History 四个页面
- OpenAI 云端语音转文字，支持中英混合，不保存音频
- OpenAI Structured Outputs 整理每日经历
- 没有 API Key 时自动使用本地简化分析，文字记录仍可使用
- 活动标签可由 AI 推荐，也可在保存前手动修改
- 模式按出现次数排序，重复两次后进入原则候选
- 所有模式和原则更新都需要用户确认
- 数据先保存在浏览器 Local Storage，并自动迁移旧版本数据
- PWA 基础配置，可从手机浏览器添加到主屏幕

## 本地运行

```bash
npm install
cp .env.example .env.local
npm run dev
```

在 `.env.local` 中加入 `OPENAI_API_KEY` 后，语音转写和完整 AI 分析才会启用。Key 只在服务端使用，不会发送到浏览器。

打开 [http://localhost:3000](http://localhost:3000)。

## 下一阶段

- 云端账号与跨设备同步
- 原则在下一次类似情境出现时主动提醒
- 原则的验证、修订和失效记录
- 原生手机封装、推送提醒和离线录入
- 周/月回顾趋势与导出
