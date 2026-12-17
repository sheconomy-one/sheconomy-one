import { useState } from 'react'

import { Button, ScrollView, Text, XStack, YStack } from '~/components/ui'
import {
  getGenericSizeChart,
  parseSellerSizeChart,
  type SizeChartKind,
  type SizeChartTable,
} from '~/commerce/lib/listing-size-chart'

type ListingSizeGuideProps = {
  kind: SizeChartKind | null
  sellerChart: string | null
}

function SizeChartTableView({ table }: { table: SizeChartTable }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <YStack minWidth={420} gap="$1">
        <XStack borderRadius={8} backgroundColor="$color2">
          {table.headers.map((header, index) => (
            <Text
              key={`${header}-${index}`}
              flex={1}
              minWidth={100}
              padding="$2"
              fontSize={12}
              fontWeight="800"
              color="$color"
            >
              {header}
            </Text>
          ))}
        </XStack>
        {table.rows.map((row, rowIndex) => (
          <XStack key={`size-row-${rowIndex}`} borderBottomWidth={1} borderColor="$borderColor">
            {table.headers.map((_, columnIndex) => (
              <Text
                key={`size-cell-${rowIndex}-${columnIndex}`}
                flex={1}
                minWidth={100}
                padding="$2"
                fontSize={13}
                color="$color"
              >
                {row[columnIndex] ?? ''}
              </Text>
            ))}
          </XStack>
        ))}
      </YStack>
    </ScrollView>
  )
}

export function ListingSizeGuide({ kind, sellerChart }: ListingSizeGuideProps) {
  const [isOpen, setIsOpen] = useState(false)
  const hasSellerChart = Boolean(sellerChart?.trim())
  if (!kind && !hasSellerChart) return null

  const sellerTable = hasSellerChart ? parseSellerSizeChart(sellerChart ?? '') : null

  return (
    <YStack gap="$2" width="100%">
      <Button
        tone="outline"
        size="$3"
        alignSelf="flex-start"
        onPress={() => setIsOpen((open) => !open)}
      >
        {isOpen ? 'Hide size guide' : 'Size guide'}
      </Button>
      {isOpen ? (
        <YStack
          gap="$2"
          padding="$3"
          borderWidth={1}
          borderColor="$borderColor"
          borderRadius={12}
          backgroundColor="$background"
        >
          <Text fontSize={14} fontWeight="800" color="$color">
            {hasSellerChart ? 'Seller size chart' : 'Generic size guide (approximate)'}
          </Text>
          {hasSellerChart ? (
            sellerTable ? (
              <SizeChartTableView table={sellerTable} />
            ) : (
              <YStack gap="$1">
                {(sellerChart ?? '')
                  .split(/\r?\n/)
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .map((line, index) => (
                    <Text key={`seller-chart-line-${index}`} fontSize={13} color="$color">
                      {line}
                    </Text>
                  ))}
              </YStack>
            )
          ) : kind ? (
            <SizeChartTableView table={getGenericSizeChart(kind)} />
          ) : null}
          {!hasSellerChart ? (
            <Text fontSize={12} color="$color10">
              Approximate reference only; sizing varies by brand and fit. Follow the seller chart when available.
            </Text>
          ) : null}
        </YStack>
      ) : null}
    </YStack>
  )
}
