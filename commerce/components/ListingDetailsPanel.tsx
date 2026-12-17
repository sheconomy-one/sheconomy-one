import { Text, YStack } from '~/components/ui'
import type { ListingSpecification } from '~/lib/listing-detail'
import { formatListingDescription } from '~/commerce/lib/listing-html'

import { HtmlContent } from '~/commerce/components/HtmlContent'
import { ListingSpecifications } from '~/commerce/components/ListingSpecifications'
import { SectionTitle } from '~/commerce/components/SectionTitle'

type ListingDetailsPanelProps = {
  description: string | null | undefined
  specifications: ListingSpecification[]
}

export function ListingDetailsPanel({ description, specifications }: ListingDetailsPanelProps) {
  const formattedDescription = formatListingDescription(description)
  const hasDescription = !!formattedDescription
  const hasSpecifications = specifications.length > 0

  if (!hasDescription && !hasSpecifications) return null

  return (
    <YStack gap="$6" width="100%" paddingTop="$2">
      {hasDescription ? (
        <YStack gap="$3" width="100%">
          <SectionTitle title="Item description" />
          <HtmlContent html={formattedDescription} />
        </YStack>
      ) : null}

      {hasSpecifications ? <ListingSpecifications specifications={specifications} /> : null}
    </YStack>
  )
}