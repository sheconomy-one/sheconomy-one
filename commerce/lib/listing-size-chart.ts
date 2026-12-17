export type SizeChartKind = 'apparel' | 'footwear'

export type SizeChartTable = {
  headers: string[]
  rows: string[][]
}

const GENERIC_SIZE_CHARTS: Record<SizeChartKind, SizeChartTable> = {
  apparel: {
    headers: ['Size', 'Chest / bust (cm)', 'Waist (cm)', 'Hip (cm)'],
    rows: [
      ['XS', '80-84', '62-66', '86-90'],
      ['S', '84-88', '66-70', '90-94'],
      ['M', '88-94', '70-76', '94-100'],
      ['L', '94-100', '76-82', '100-106'],
      ['XL', '100-108', '82-90', '106-114'],
      ['XXL', '108-116', '90-98', '114-122'],
    ],
  },
  footwear: {
    headers: ['UK / India size', 'Approx. foot length (cm)'],
    rows: [
      ['3', '22.0'],
      ['4', '22.9'],
      ['5', '23.7'],
      ['6', '24.6'],
      ['7', '25.4'],
      ['8', '26.2'],
      ['9', '27.1'],
      ['10', '27.9'],
      ['11', '28.8'],
    ],
  },
}

export function getListingSizeChartKind(
  category: string | null | undefined,
  title: string | null | undefined,
): SizeChartKind | null {
  const text = `${category ?? ''} ${title ?? ''}`.toLowerCase()

  if (/\b(shoes?|footwear|sneakers?|trainers?|boots?|sandals?|slippers?|heels?|loafers?)\b/.test(text)) {
    return 'footwear'
  }
  if (
    /\b(clothing|clothes|apparel|dress(?:es)?|gowns?|shirts?|tops?|blouses?|t-?shirts?|jeans|trousers|pants|skirts|shorts|sweaters?|hoodies|jackets?|coats|leggings|sarees?|kurtas?)\b/.test(
      text,
    )
  ) {
    return 'apparel'
  }
  return null
}

export function getGenericSizeChart(kind: SizeChartKind): SizeChartTable {
  return GENERIC_SIZE_CHARTS[kind]
}

export function parseSellerSizeChart(value: string): SizeChartTable | null {
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length < 2) return null

  const firstLine = lines[0]
  const delimiter = firstLine.includes('|') ? '|' : firstLine.includes('\t') ? '\t' : null
  if (!delimiter) return null

  const parsedRows = lines.map((line) =>
    line
      .split(delimiter)
      .map((cell) => cell.trim())
      .filter((cell, index, cells) => !(index === 0 && !cell) && !(index === cells.length - 1 && !cell)),
  )
  const headers = parsedRows[0]
  if (headers.length < 2) return null

  const rows = parsedRows
    .slice(1)
    .filter(
      (row) =>
        !row.every((cell) => /^:?-{3,}:?$/.test(cell)) &&
        row.some(Boolean),
    )
    .map((row) => headers.map((_, index) => row[index] ?? ''))

  return rows.length ? { headers, rows } : null
}
