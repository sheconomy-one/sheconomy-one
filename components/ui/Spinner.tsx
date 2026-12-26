import { forwardRef } from 'react'
import type { GetProps } from 'tamagui'
import { Spinner as TSpinner } from 'tamagui'

import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'

type SpinnerProps = GetProps<typeof TSpinner>

/**
 * Storefront must never show a stuck spinner. Large loading states paint
 * skeleton blocks so every screen still has content while data arrives.
 * Small/in-button spinners stay empty so submit chrome does not jump.
 */
export const Spinner = forwardRef<any, SpinnerProps>(function Spinner(props, _ref) {
  const color = typeof props.color === 'string' ? props.color.toLowerCase() : ''
  const overlay = color === 'white' || color === '#fff' || color === '#ffffff'
  if (props.size === 'large' && !overlay) {
    return <SoftLoadFallback />
  }
  return null
})

Spinner.displayName = 'Spinner'
