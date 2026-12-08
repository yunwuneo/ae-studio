import fs from 'fs'
import path from 'path'
import ExcelJS from 'exceljs'
import PptxGenJS from 'pptxgenjs'
import { EVENT_DOMAIN_PRESETS } from '../../shared/presets'
import type { ClientProfile, Project } from '../../shared/types'
import { sniffRasterImage } from '../research/safeFetch'
import { readLibraryImageFile } from '../storage/libraryFiles'

function tryAddReferenceImage(
  slide: ReturnType<PptxGenJS['addSlide']>,
  filePath: string,
  placement: Omit<Parameters<ReturnType<PptxGenJS['addSlide']>['addImage']>[0], 'path' | 'data'>
): boolean {
  try {
    const buffer = readLibraryImageFile(filePath, true)
    const raster = sniffRasterImage(buffer)
    if (!raster) return false
    slide.addImage({ ...placement, data: `data:${raster.mimeType};base64,${buffer.toString('base64')}` })
    return true
  } catch {
    return false
  }
}

function computeMilestoneDate(targetDate: string, daysBefore: number): string {
  if (!targetDate) return '待定开展日'
  const dt = new Date(targetDate)
  if (Number.isNaN(dt.getTime())) return '待定开展日'
  dt.setDate(dt.getDate() - daysBefore)
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export async function generatePptxFile(
  project: Project,
  client: ClientProfile | undefined,
  targetPath: string,
  resolveImage: (fileName: string) => string | null
): Promise<void> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.author = 'AE Studio'
  pptx.subject = project.name
  pptx.title = project.name

  const preset = EVENT_DOMAIN_PRESETS[project.eventType]
  const slides = [...project.deckSlides].sort((a, b) => a.orderIndex - b.orderIndex)

  const C_BG = 'F8F8F6'
  const C_DARK = '181A1D'
  const C_MUTED = '6B7280'
  const C_ACCENT = '225D4E'
  const C_CARD = 'FFFFFF'
  const C_BORDER = 'E5E7EB'

  const refMap = new Map(project.references.map((r) => [r.id, r]))

  if (slides.length === 0) {
    const s = pptx.addSlide()
    s.background = { color: C_DARK }
    s.addText(project.name, {
      x: 0.8,
      y: 2.2,
      w: 11.5,
      h: 1,
      fontSize: 32,
      bold: true,
      color: 'FFFFFF'
    })
    s.addText(`${client?.name || ''} · ${preset.label} | ${project.city}`, {
      x: 0.8,
      y: 3.3,
      w: 11.5,
      h: 0.6,
      fontSize: 16,
      color: 'D1D5DB'
    })
  } else {
    for (const [index, slideData] of slides.entries()) {
      const slide = pptx.addSlide()
      const isCover = index === 0
      slide.background = { color: isCover ? C_DARK : C_BG }

      const linkedImages = slideData.referenceIds
        .flatMap((id) => {
          const reference = refMap.get(id)
          const filePath = reference?.localImagePath && resolveImage(path.basename(reference.localImagePath))
          return filePath ? [{ title: reference.title, filePath }] : []
        })

      if (isCover) {
        const hasImage = linkedImages.some((image) => tryAddReferenceImage(slide, image.filePath, {
          x: 8.2, y: 0.7, w: 4.5, h: 6.0,
          sizing: { type: 'cover', w: 4.5, h: 6.0 }
        }))
        const textWidth = hasImage ? 7.0 : 11.2
        slide.addShape(pptx.ShapeType.rect, {
          x: 0.8,
          y: 1.4,
          w: 0.9,
          h: 0.06,
          fill: { color: '86B8A3' }
        })
        slide.addText(`${client?.name || 'BRAND PROPOSAL'}  ·  ${preset.shortLabel.toUpperCase()}`, {
          x: 0.8,
          y: 1.7,
          w: textWidth,
          h: 0.4,
          fontSize: 12,
          color: 'A7B5AE',
          bold: true
        })
        slide.addText(slideData.title, {
          x: 0.8,
          y: 2.25,
          w: textWidth,
          h: 1.5,
          fontSize: 30,
          bold: true,
          color: 'FFFFFF'
        })
        if (slideData.subtitle) {
          slide.addText(slideData.subtitle, {
            x: 0.8,
            y: 3.85,
            w: textWidth,
            h: 0.65,
            fontSize: 15,
            color: 'D1D5DB'
          })
        }
        slide.addText(slideData.keyMessage, {
          x: 0.8,
          y: 4.85,
          w: textWidth,
          h: 1.0,
          fontSize: 13.5,
          italic: true,
          color: 'C4DDD2'
        })
        slide.addText(`AE Studio · 客策一体提案 | ${project.city}`, {
          x: 0.8,
          y: 6.75,
          w: textWidth,
          h: 0.35,
          fontSize: 10,
          color: '7E8794'
        })
      } else {
        slide.addText(`${String(index + 1).padStart(2, '0')}  /  ${slideData.slideType}`, {
          x: 0.7,
          y: 0.45,
          w: 6,
          h: 0.3,
          fontSize: 10,
          bold: true,
          color: C_ACCENT
        })
        slide.addText(project.name, {
          x: 7.5,
          y: 0.45,
          w: 5.1,
          h: 0.3,
          fontSize: 9,
          color: C_MUTED,
          align: 'right'
        })

        slide.addText(slideData.title, {
          x: 0.7,
          y: 0.8,
          w: 11.9,
          h: 0.62,
          fontSize: 21,
          bold: true,
          color: C_DARK
        })
        if (slideData.subtitle) {
          slide.addText(slideData.subtitle, {
            x: 0.7,
            y: 1.42,
            w: 11.9,
            h: 0.35,
            fontSize: 11.5,
            color: C_MUTED
          })
        }

        // Key message callout bar
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.7,
          y: 1.9,
          w: 11.9,
          h: 0.68,
          fill: { color: 'EDF4F1' },
          line: { color: 'CDE0D8', width: 1 }
        })
        slide.addText(`核心观点：${slideData.keyMessage}`, {
          x: 0.9,
          y: 1.98,
          w: 11.5,
          h: 0.52,
          fontSize: 12.5,
          bold: true,
          color: C_ACCENT,
          valign: 'middle'
        })

        // Left card: Bullets
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.7,
          y: 2.8,
          w: 7.45,
          h: 4.0,
          fill: { color: C_CARD },
          line: { color: C_BORDER, width: 1 }
        })
        slide.addText('内容要点', {
          x: 0.95,
          y: 3.0,
          w: 4,
          h: 0.3,
          fontSize: 11,
          bold: true,
          color: C_MUTED
        })
        const bulletText = slideData.bullets.map((b) => `•  ${b}`).join('\n\n')
        slide.addText(bulletText || '（暂无要点）', {
          x: 0.95,
          y: 3.36,
          w: 6.95,
          h: 3.25,
          fontSize: 12,
          color: C_DARK,
          valign: 'top',
          breakLine: true
        })

        // Right card: Real Embedded Reference Photo + Visual Guidance
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 8.38,
          y: 2.8,
          w: 4.22,
          h: 4.0,
          fill: { color: C_CARD },
          line: { color: C_BORDER, width: 1 }
        })

        const linkedImage = linkedImages.find((image) => tryAddReferenceImage(slide, image.filePath, {
          x: 8.54, y: 2.96, w: 3.9, h: 2.25,
          sizing: { type: 'cover', w: 3.9, h: 2.25 }
        }))
        if (linkedImage) {
          slide.addText(`参考图：${linkedImage.title}`, {
            x: 8.54,
            y: 5.28,
            w: 3.9,
            h: 0.36,
            fontSize: 9.5,
            bold: true,
            color: C_ACCENT
          })
          slide.addText(`版式：${slideData.layoutHint}\n${slideData.visualNotes}`, {
            x: 8.54,
            y: 5.66,
            w: 3.9,
            h: 1.0,
            fontSize: 9.5,
            color: C_MUTED,
            valign: 'top'
          })
        } else {
          slide.addText('版面与视觉建议', {
            x: 8.62,
            y: 3.0,
            w: 3.7,
            h: 0.3,
            fontSize: 11,
            bold: true,
            color: C_ACCENT
          })
          slide.addText(`版式：${slideData.layoutHint}\n\n视觉提示：${slideData.visualNotes}`, {
            x: 8.62,
            y: 3.38,
            w: 3.7,
            h: 3.2,
            fontSize: 11,
            color: C_MUTED,
            valign: 'top'
          })
        }

        slide.addText(`AE Studio · ${client?.name || ''} | 第 ${index + 1} / ${slides.length} 页`, {
          x: 0.7,
          y: 7.0,
          w: 11.9,
          h: 0.3,
          fontSize: 9,
          color: C_MUTED
        })
      }

      if (slideData.speakerNotes) {
        slide.addNotes(slideData.speakerNotes)
      }
    }
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true })
  await pptx.writeFile({ fileName: targetPath })
}

export async function generateXlsxFile(project: Project, targetPath: string): Promise<void> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'AE Studio'
  wb.created = new Date()

  // Sheet 1: Budget with live Excel SUM formulas
  const wsBudget = wb.addWorksheet('初始报价估算表')
  wsBudget.columns = [
    { header: '科目分类', key: 'category', width: 24 },
    { header: '费用项目', key: 'name', width: 34 },
    { header: '规格说明', key: 'spec', width: 32 },
    { header: '数量', key: 'quantity', width: 10 },
    { header: '单位', key: 'unit', width: 8 },
    { header: '预估单价下限(¥)', key: 'unitPriceMin', width: 16 },
    { header: '预估单价上限(¥)', key: 'unitPriceMax', width: 16 },
    { header: '小计下限(¥)', key: 'subMin', width: 16 },
    { header: '小计上限(¥)', key: 'subMax', width: 16 },
    { header: '优先级', key: 'priority', width: 10 },
    { header: '备注', key: 'notes', width: 28 }
  ]

  wsBudget.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  wsBudget.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF225D4E' }
  }

  const startDataRow = 2
  project.execution.budgetItems.forEach((item, idx) => {
    const r = startDataRow + idx
    const row = wsBudget.addRow({
      category: item.category,
      name: item.name,
      spec: item.spec,
      quantity: item.quantity,
      unit: item.unit,
      unitPriceMin: item.unitPriceMin,
      unitPriceMax: item.unitPriceMax,
      subMin: { formula: `D${r}*F${r}`, result: item.quantity * item.unitPriceMin },
      subMax: { formula: `D${r}*G${r}`, result: item.quantity * item.unitPriceMax },
      priority: item.priority === 'must' ? '必选' : item.priority === 'recommended' ? '推荐' : '备选',
      notes: item.notes
    })
    for (const col of [6, 7, 8, 9]) {
      row.getCell(col).numFmt = '¥#,##0'
    }
  })

  const lastDataRow = startDataRow + project.execution.budgetItems.length - 1
  const totalMin = project.execution.budgetItems.reduce(
    (s, i) => s + i.quantity * i.unitPriceMin,
    0
  )
  const totalMax = project.execution.budgetItems.reduce(
    (s, i) => s + i.quantity * i.unitPriceMax,
    0
  )

  const totalRow = wsBudget.addRow({
    category: '合计估算',
    name: `Brief 预算红线：¥${project.budgetMin.toLocaleString()} ~ ¥${project.budgetMax.toLocaleString()}`,
    subMin:
      lastDataRow >= startDataRow
        ? { formula: `SUM(H${startDataRow}:H${lastDataRow})`, result: totalMin }
        : 0,
    subMax:
      lastDataRow >= startDataRow
        ? { formula: `SUM(I${startDataRow}:I${lastDataRow})`, result: totalMax }
        : 0
  })
  totalRow.font = { bold: true }
  totalRow.getCell(8).numFmt = '¥#,##0'
  totalRow.getCell(9).numFmt = '¥#,##0'

  // Sheet 2: Materials
  const wsMat = wb.addWorksheet('初始物料点位清单')
  wsMat.columns = [
    { header: '所属空间分区', key: 'zoneName', width: 24 },
    { header: '物料/点位名称', key: 'itemName', width: 32 },
    { header: '类别', key: 'category', width: 16 },
    { header: '参考尺寸', key: 'dimensions', width: 24 },
    { header: '建议材质与工艺', key: 'craftSpec', width: 36 },
    { header: '数量', key: 'quantity', width: 10 },
    { header: '单位', key: 'unit', width: 8 },
    { header: '可复用', key: 'reusable', width: 10 },
    { header: '制作工期(天)', key: 'leadTimeDays', width: 12 },
    { header: '预估单价(¥)', key: 'estimatedUnitPrice', width: 14 },
    { header: '执行备注', key: 'notes', width: 30 }
  ]
  wsMat.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  wsMat.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1F2937' }
  }

  for (const m of project.execution.materials) {
    const row = wsMat.addRow({
      ...m,
      reusable: m.reusable ? '是' : '否'
    })
    row.getCell(10).numFmt = '¥#,##0'
  }

  // Sheet 3: Timeline with auto-calculated dates
  const wsTime = wb.addWorksheet('初步倒排框架')
  wsTime.columns = [
    { header: '阶段', key: 'phase', width: 16 },
    { header: '倒计时', key: 'offset', width: 10 },
    { header: '计划日期', key: 'calendarDate', width: 14 },
    { header: '关键里程碑', key: 'title', width: 36 },
    { header: '负责角色', key: 'ownerRole', width: 18 },
    { header: '关键交付物', key: 'deliverable', width: 34 },
    { header: '风险提示', key: 'riskWarning', width: 36 }
  ]
  wsTime.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  wsTime.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF374151' }
  }

  for (const ms of project.execution.milestones) {
    wsTime.addRow({
      phase: ms.phase,
      offset: ms.daysBeforeEvent === 0 ? 'D-Day' : `D-${ms.daysBeforeEvent}`,
      calendarDate: computeMilestoneDate(project.targetDate, ms.daysBeforeEvent),
      title: ms.title,
      ownerRole: ms.ownerRole,
      deliverable: ms.deliverable,
      riskWarning: ms.riskWarning
    })
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true })
  await wb.xlsx.writeFile(targetPath)
}

export function generateMarkdownOutline(project: Project, client?: ClientProfile): string {
  const preset = EVENT_DOMAIN_PRESETS[project.eventType]
  const lines: string[] = [
    `# ${project.name}`,
    '',
    `- **客户**：${client?.name || '未关联'}`,
    `- **活动类型**：${preset.label}`,
    `- **城市与场地**：${project.city}（${project.venueType}，${project.venueAreaSqm}㎡）`,
    `- **预算区间**：¥${project.budgetMin.toLocaleString()} ~ ¥${project.budgetMax.toLocaleString()}`,
    `- **目标开展日**：${project.targetDate || '待定'}`,
    '',
    '---',
    '## 一、多套策略创意方向',
    ''
  ]

  for (const dir of project.strategies) {
    lines.push(`### ${dir.label}：${dir.title}${dir.isPrimary ? '（当前主推）' : ''}`)
    lines.push(`- **定位**：${dir.positioningTag}`)
    lines.push(`- **核心口号**：${dir.slogan}`)
    lines.push(`- **人群洞察**：${dir.insight}`)
    lines.push(`- **Big Idea**：${dir.bigIdea}`)
    lines.push(`- **视觉定调**：${dir.visualDirection}`)
    lines.push(`- **预算契合度**：${dir.budgetFitScore}/100（${dir.budgetFitComment}）`)
    lines.push('- **空间分区**：')
    for (const z of dir.spatialZones) {
      lines.push(
        `  - ${z.name} (${z.areaRatio})：${z.purpose}｜视觉锚点：${z.keyVisualElement}｜工艺：${z.craftHint}`
      )
    }
    lines.push('- **互动机制**：')
    for (const m of dir.interactionMechanics) {
      lines.push(`  - ${m}`)
    }
    lines.push('- **传播钩子**：')
    for (const h of dir.viralHooks) {
      lines.push(`  - ${h}`)
    }
    lines.push('')
  }

  const adoptedNodes = project.mindmap.nodes.filter((n) => n.adopted && n.parentId !== null)
  if (adoptedNodes.length > 0) {
    lines.push('---', '## 二、思维导图已采纳核心节点', '')
    for (const n of adoptedNodes) {
      lines.push(`- **[${n.category}] ${n.title}**：${n.detail}${n.costTag ? `（${n.costTag}）` : ''}`)
    }
    lines.push('')
  }

  if (project.deckSlides.length > 0) {
    lines.push('---', '## 三、PPT 提案大纲', '')
    for (const [i, s] of project.deckSlides.entries()) {
      lines.push(`### P${i + 1} · [${s.slideType}] ${s.title}`)
      lines.push(`> **核心观点**：${s.keyMessage}`)
      for (const b of s.bullets) {
        lines.push(`- ${b}`)
      }
      if (s.visualNotes) lines.push(`- *视觉建议*：${s.visualNotes}`)
      if (s.speakerNotes) lines.push(`- *演讲口播*：${s.speakerNotes}`)
      lines.push('')
    }
  }

  if (project.execution.budgetItems.length > 0) {
    const sumMin = project.execution.budgetItems.reduce((a, b) => a + b.quantity * b.unitPriceMin, 0)
    const sumMax = project.execution.budgetItems.reduce((a, b) => a + b.quantity * b.unitPriceMax, 0)
    lines.push(
      '---',
      `## 四、初始预算估算（¥${sumMin.toLocaleString()} ~ ¥${sumMax.toLocaleString()}）`,
      ''
    )
    for (const b of project.execution.budgetItems) {
      lines.push(
        `- **${b.category}**｜${b.name}：¥${(b.quantity * b.unitPriceMin).toLocaleString()} ~ ¥${(
          b.quantity * b.unitPriceMax
        ).toLocaleString()}（${b.spec}）`
      )
    }
  }

  return lines.join('\n')
}
