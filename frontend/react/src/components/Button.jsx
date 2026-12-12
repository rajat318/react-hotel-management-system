import { Link } from 'react-router'

const variants = new Set(['gold', 'outline', 'dark', 'danger', 'success'])
const sizes = new Set(['sm', 'md'])

export default function Button({
  children,
  variant = 'gold',
  size = 'md',
  className = '',
  to,
  href,
  type = 'button',
  ...props
}) {
  const safeVariant = variants.has(variant) ? variant : 'gold'
  const safeSize = sizes.has(size) ? size : 'md'
  const classes = ['btn', `btn-${safeVariant}`, `btn-${safeSize}`, className]
    .filter(Boolean)
    .join(' ')

  if (to) {
    return (
      <Link className={classes} to={to} {...props}>
        {children}
      </Link>
    )
  }

  if (href) {
    return (
      <a className={classes} href={href} {...props}>
        {children}
      </a>
    )
  }

  return (
    <button className={classes} type={type} {...props}>
      {children}
    </button>
  )
}
