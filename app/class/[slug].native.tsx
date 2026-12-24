import { useCallback } from 'react'
import { useParams } from 'one'

import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { fetchProgramBySlug } from '~/class/lib/programs'
import { ProgramScreen } from '~/class/screens/ProgramScreen'
import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'
import { useNativeLoader } from '~/hooks/useNativeLoader'

export default function ProgramNativePage() {
  const { slug } = useParams<{ slug: string }>()
  const loader = useCallback(() => fetchProgramBySlug(slug ?? ''), [slug])
  const { data, loading } = useNativeLoader(loader, {
    cacheKey: slug ? `route:class:${slug}` : undefined,
  })

  return (
    <AppErrorBoundary scope="Program">
      {loading && !data?.program ? (
        <SoftLoadFallback />
      ) : (
        <ProgramScreen initialProgram={data?.program ?? null} />
      )}
    </AppErrorBoundary>
  )
}
