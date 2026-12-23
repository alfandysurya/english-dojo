import type { SVGProps } from 'react'

// One line style: 24px grid, 1.8 stroke, round ends. Add an icon by adding a path.
export const iconPaths = {
  home: 'M3.5 11 12 4l8.5 7M5.5 9.5V20h13V9.5',
  book: 'M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5v13',
  repeat: 'M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 4v4h-4',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  folder: 'M3.5 7.5v10a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2H12l-2-2.5H5.5a2 2 0 0 0-2 2z',
  chart: 'M5 20v-7M12 20V5M19 20v-10',
  layers: 'm12 4 8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.500-4.500M3.500 16.500 12 21l8.500-4.500',
  grid: 'M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z',
  spark: 'M12 3c.6 5 3.400 8.200 9 9-5.600.8-8.400 4-9 9-.6-5-3.400-8.200-9-9 5.600-.8 8.400-4 9-9z',
  search: 'M11 4.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M20 20l-4.400-4.400',
  bell: 'M6 16.500V11a6 6 0 1 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.500 20c.8-3.700 3.700-5.500 7.500-5.500s6.700 1.800 7.500 5.500',
  users: 'M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M2.500 19.500c.6-3.300 3.100-5 6.500-5s5.900 1.700 6.500 5M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14.900c2 .7 3.200 2.200 3.500 4.600',
  calendar: 'M4 6.500h16V20H4zM4 10.500h16M8 4v4M16 4v4',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 7.500V12l3 2',
  flame: 'M12 3c1 3.500 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.700 2.200C10.500 8 11 5 12 3z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.500 10 17 19 7.500',
  chevronRight: 'm9 6 6 6-6 6',
  chevronLeft: 'm15 6-6 6 6 6',
  chevronDown: 'm6 9 6 6 6-6',
  arrowUpRight: 'M7 17 17 7M9 7h8v8',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  more: 'M5.500 12h.01M12 12h.01M18.500 12h.01',
  edit: 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500',
  trash: 'M4.500 7h15M9 7V4.500h6V7M6.500 7l1 13h9l1-13M10 11v5M14 11v5',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  download: 'M12 4v11M7 10.500l5 5 5-5M4.500 20h15',
  upload: 'M12 16V5M7 9.500l5-5 5 5M4.500 20h15',
  eye: 'M2.500 12C5 7.500 8.200 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.700 6.500-9.500 6.500S5 16.500 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  lock: 'M5.500 11h13v9h-13zM8.500 11V8a3.500 3.500 0 1 1 7 0v3',
  info: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 11.500V16M12 8.200h.01',
  alert: 'M12 4 2.800 20h18.400zM12 10v4.500M12 17.200h.01',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z',
  monitor: 'M3.500 5h17v11h-17zM9 20h6M12 16v4',
  tablet: 'M5.500 3h13v18h-13zM11 18h2',
  phone: 'M7.500 2.500h9v19h-9zM11 18.500h2',
  navSide: 'M3.500 5h17v14h-17zM9.500 5v14M5.800 8.500h1.400M5.800 11.500h1.400',
  navTop: 'M3.500 5h17v14h-17zM3.500 10h17M6 7.500h1.500M10 7.500h1.500',
  collapse: 'M20 12H9M13 8l-4 4 4 4M4.500 5v14',
  expand: 'M4 12h11M11 8l4 4-4 4M19.500 5v14',
} as const

export type IconName = keyof typeof iconPaths
export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> { name: IconName; size?: number }

export function Icon({ name, size = 20, strokeWidth = 1.8, ...rest }: IconProps) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={name === 'more' ? 2.6 : strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}>
      <path d={iconPaths[name]} />
    </svg>
  )
}
