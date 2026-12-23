import 'react'
// Lets style={{ '--anything': … }} type-check.
declare module 'react' {
  interface CSSProperties { [key: `--${string}`]: string | number | undefined }
}
