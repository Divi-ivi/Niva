export function Chip({
  children,
  active = false,
  softActive = false,
  isStatic = false,
  type = 'button',
  className = '',
  ...props
}) {
  const classes = [
    'niva-chip',
    active ? 'niva-chip--active' : '',
    softActive ? 'niva-chip--soft-active' : '',
    isStatic ? 'niva-chip--static' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (isStatic) {
    return (
      <span className={classes} {...props}>
        {children}
      </span>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
