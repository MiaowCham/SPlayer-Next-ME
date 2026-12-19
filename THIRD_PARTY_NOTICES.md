# 第三方声明

## 汉语拼音识别与发音补全

“隐藏中文发音”和普通话发音补全使用 [zh-lx/pinyin-pro](https://github.com/zh-lx/pinyin-pro)
`3.29.3` 的普通话字典核对读音。版权所有 `Copyright (c) 2022-present zh-lx`，
采用 MIT 许可证，完整文本随应用分发，见 [许可证](public/licenses/pinyin-pro.txt)。
字典按需延迟加载，分类与展示过滤为本项目实现。

## 粤拼发音词典

粤拼补全使用 [CanCLID/to-jyutping](https://github.com/CanCLID/to-jyutping) 3.1.1，采用 BSD-2-Clause 许可证。版权声明和许可条款见 [随包许可证](public/licenses/to-jyutping.txt)。

## 仿 Apple Music 背景

`src/modules/apple-music-background/` 中的网格数据、算法、着色器与渲染管线参考并改写自
[WXRIW/Lyricify-Backgrounds](https://github.com/WXRIW/Lyricify-Backgrounds)。
参考版本：`bdd31b5c5f678bbdf8946c6258883291f6b58657`。
原项目采用 Apache-2.0；本项目将 C# / HLSL 实现移植为 TypeScript / WebGL2 / GLSL ES，
完整许可证随渲染端资源分发，见 [许可证](public/licenses/Lyricify-Backgrounds.txt) 和
[移植声明](public/licenses/Lyricify-Backgrounds-NOTICE.txt)。

## Apple Music TTML 歌词来源

`electron/main/services/appleMusicLyrics.ts` 的请求流程参考并改写自
[am-ttml-fetch](https://github.com/kid141252010/am-ttml-fetch)，版权所有 1412。

参考版本：`a67c4e2efc616b164ca001e1a4bb306fb3f606b8`（2026-08-25）。
原项目采用 AGPL-3.0-or-later；本项目同样采用 AGPL-3.0，因此该改写实现按
AGPL-3.0-or-later 提供。完整许可证文本见本仓库 [LICENSE](LICENSE)。

## 日语发音词典（本地维护）

- Kuromoji.js 0.1.2（kuromoji-0.1.2）: https://github.com/takuyaa/kuromoji.js ，Apache-2.0，public/licenses/kuromoji-apache.txt
- IPADIC mecab-ipadic-2.7.0-20070801: 上述项目 NOTICE.md，原始权利声明见 public/licenses/kuromoji-ipadic.txt
- WanaKana 5.3.1: https://github.com/WaniKani/WanaKana ，MIT，public/licenses/wanakana.txt

## ME 标识字体

`ME` 标识（Logo、加载页、关于软件及文档站点）使用 [Alimama FangYuanTi VF（阿里妈妈方圆体 VF）](https://fontx.cn/fonts/871/alimama-fangyuanti-vf) Regular 字重（经 `@fontpkg/alimama-fang-yuan-ti-vf` 1.0.5 分发），采用 SIL Open Font License 1.1 许可证。

## 韩语与俄语发音词典（本项目维护）

- `resources/lyric-dictionaries/ko-romanization-v1.json`：基于韩国文化体育观光部修订罗马字标音法与常用连音/不规则读音规则整理，由本仓库维护。
- `resources/lyric-dictionaries/ru-latin-v1.json`：基于俄语西里尔字母常见拉丁化转写与口语读音规则整理，由本仓库维护。

上述两份离线词典数据无第三方外部依赖，随本仓库按 `AGPL-3.0` 许可证分发，完整许可证见 [LICENSE](LICENSE)。
