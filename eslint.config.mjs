import { FlatCompat } from '@eslint/eslintrc'

const compat = new FlatCompat({ baseDirectory: import.meta.dirname })

const config = [
  { ignores: ['.next/**', 'node_modules/**', 'components/ui/**'] },
  ...compat.extends('next/core-web-vitals'),
  // Images are remote demo photos served unoptimized (see next.config.js).
  { rules: { '@next/next/no-img-element': 'off' } },
]

export default config
