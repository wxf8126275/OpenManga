> 中文译本，对应英文原文 [docs/PRINT.md](../PRINT.md)。翻译可能滞后于英文原文。

# 印刷工作流

一个项目如何变成一本印刷书：内页 PDF、包绕式封面，以及在送往印厂前对内页进行印前检查的 preflight。这里的一切都是像其他导出一样的确定性合成（不调用 AI，不产生费用），通过 `POST /api/projects/:projectId/exports` 排队。数字遵循 Amazon KDP 的平装书规格，这是按需印刷的常用参考；封面可为其他印厂采用自定义纸张厚度。几何计算位于 `packages/domain/src/print.ts`，因此 API 的检查和 worker 的渲染使用同一套版式。

## 内页 PDF（`pdf`）

在页面尺寸、页边距、出血、DPI 和阅读方向（`docs/DEPLOYMENT.md`）之上，`pdf` 选项还接受：

| 选项 | 默认值 | 作用 |
| --- | --- | --- |
| `pdf.toc` | `false` | 封面之后（如果 PDF 有封面）的目录页：范围内每一章及其起始 PDF 页码。以内页尺寸作为图片绘制，并留出宽边距，使全出血裁切永远不会切到它。 |
| `pdf.rectoChapters` | `false` | 每章都从 recto（右手页，即奇数页）开始：任何将要从 verso 开始的章节之前插入一个空白页。空白页是真实的 PDF 页面，带有书籍的 trim 和 bleed 框，无内容。 |
| `pdf.metadata` | 见下 | PDF 文档信息中的书籍元数据：`title`（默认：导出的标题）、`author`（项目的作者）、`subject`（项目描述）、`keywords`（列表，以逗号分隔写入）、`language`（项目语言，写为目录的 `/Lang`）。 |

KDP 内页没有封面页（封面是独立文件）；其他页面尺寸将项目封面保留为第 1 页，它在 recto 和目录编号中算作一页。页码按 PDF 页从 1 开始：奇数页是 recto。在 KDP 书籍中，trim 框位于外侧边缘（recto 的右侧、verso 的左侧）。

## 封面（`print_cover`）

一个 PDF 页面：封底、书脊和封面并排，每侧外缘有 0.125" 的出血，并设置了 trim 框。它需要项目封面画作（Overview → Generate cover）和一个印刷尺寸：`pdf.pageSize` 可以是除 `source` 之外的任何尺寸（UI 从 KDP 6" × 9" 开始）。`pdf.dpi` 设置渲染分辨率（印刷用 300）。

- **书脊宽度**：页数乘以每页纸张厚度：`print.paper` 为 `white` 0.002252"、`cream` 0.0025"、`color` 0.002347"（KDP 的数据），或其他印厂用 `print.paperThicknessMm`。页数是 `print.pageCount`，否则取内页的，按 PDF 实际打印的方式计数，使用相同的 `pdf.toc` 和 `pdf.rectoChapters`（不含封面页）。
- **封面**：封面画作铺满封面及其出血（居中裁切），标题靠近顶部、作者靠近底部，两者都在安全区内（trim 内 0.125"）。标题会缩小以容纳最多三行，最小 14 pt。
- **书脊**：标题，空间允许时加上作者，从上往下读，距每个折痕 0.0625"。KDP 对少于 79 页的书不印书脊文字，因此更薄的书得到朴素书脊。
- **封底**：封面画作的暗色罩染，以及条形码区域上方的项目描述，11 pt（缩到 8 pt 以容纳）：2" × 1.2"，距书脊折痕和底部 trim 0.25"，为印厂的条形码留空。
- **从右到左的书**（项目的阅读方向或 `pdf.readingDirection` 为 `rtl`）在右侧装订，因此平铺封面被镜像：封面在左，封底在右，条形码紧邻书脊。

### 渲染前的检查

`GET /api/projects/:projectId/print/cover?pageSize=&paper=&pageCount=&paperThicknessMm=&chapterId=&toc=&rectoChapters=` 返回页数、版式（尺寸、面板、安全区、条形码框、文本块）及其问题，不读取任何图片。Exports 页面会随选项变化实时显示。问题：

| 代码 | 严重级别 | 何时 |
| --- | --- | --- |
| `no_cover_art` | block | 项目没有封面画作。导出被拒绝（400）。 |
| `art_low_dpi` | warn | 画作在含出血的整个封面上低于 300 DPI；消息会说明所需的像素尺寸。 |
| `spine_no_text` | info | 少于 79 页：朴素书脊。 |
| `spine_text_small` | warn | 书脊太薄，其文字将小于 5 pt：朴素书脊。 |
| `spine_text_cut`、`title_cut`、`back_text_cut` | warn | 文本按其最小尺寸仍放不下，被以 "…" 截短。 |
| `page_count_low`、`page_count_high` | warn | 超出 KDP 的 24 到 828 页（cream 为 776）。 |
| `text_outside_safe` | warn | 渲染后发现：由于版式的字形宽度是估算值，绘制出的文本会逐像素对照安全区测量。 |

完成任务的 `result.cover` 保存尺寸和每个问题。文件：`<title>_<scope>_cover.pdf`，以及 `<title>_<scope>_cover_guides.png`，一张 1600 px 的预览，上面画有 trim 和折痕（青色）、安全区（品红，虚线）和条形码框，Exports 页面会显示它。

## Preflight（`print_preflight`）

完全按 PDF 导出使用相同 `pdf` 选项（目录页、空白 verso、页面尺寸、缩放）的方式渲染内页，并测量每一页，但不写出 PDF。报告是任务的 `result.preflight` 和文件 `<title>_<scope>_preflight.json`；Exports 页面显示其摘要、问题、字体以及每一页的表格。

| 每页 | 如何测量 |
| --- | --- |
| `imageDpi` | 页面图像像素在其印刷宽度上的密度。 |
| `artDpi` | 任何面板画作中的最低值：其裁切保留的源像素（应用焦点和缩放后）在面板印刷宽度上的密度。面板会被放大到其画框中，因此这个数字才体现清晰度。 |
| `inkPct` | 最暗 0.5 mm 区域的总墨量（C+M+Y+K），经下文的 CMYK 配置文件。灰度或黑白项目只使用黑墨印刷，因此其墨量即灰度水平（最多 100%）。 |
| `shiftPct` | 软打样相对于页面的平均颜色变化，0–100。变化最大的页面在打样查看器中预选。 |
| `textOutsideSafe` | 气泡、旁白框和 SFX（它们的框）位于安全区外：KDP 尺寸下为 trim 内 0.25"，装订侧使用 KDP 的订口（150 页以内 0.375"，之后为 0.5"、0.625"、0.75"，超过 700 页为 0.875"）；其他尺寸为 5 mm。 |

报告级问题：`low_dpi`（低于 300 DPI）、`ink_over_limit`（总墨量超过 300%）、`text_outside_safe`、`page_count_low`（KDP 尺寸少于 24 页）、`odd_page_count`（info：印刷书会加一个空白末页）、`font_missing`（渲染服务器没有的排字字体，因此用了回退字体绘制）和 `fonts_rasterized`（info）。字体报告列出排字使用的每种字体、使用频率，以及渲染服务器上的 fontconfig 是否拥有它。字体从不嵌入，因为不需要：PDF 保存页面图像，排字以页面分辨率绘制进像素，因此印厂的 "fonts not embedded" 检查可以通过。

### 软打样

`GET /api/pages/:id/render.png?proof=cmyk` 返回转换成 CMYK 再转回 sRGB 的排字页面，因此印刷机无法实现的颜色会在屏幕上偏移，正如它们在纸上的样子；`?proof=grey` 将其显示为黑墨内页。preflight 报告会把页面渲染图与其打样并排显示（灰度与黑白项目显示为 `grey`）。

CMYK 配置文件是 libvips 内置的通用配置文件（Graeme Gill 的公有领域 "Chemical proof"），也是渲染镜像中唯一的 CMYK 配置文件：它显示哪些颜色会偏移以及一页大约耗多少墨，而不是某台印厂的实际输出。其分色使用较重的灰替代，因此纯黑约为 200% 墨量；300% 的上限标记的是高密度饱和色，而不是普通黑色。
