export function Card({
  children,
  large = false,
  muted = false,
  className = '',
  ...props
}) {
  const classes = [
    'niva-card',
    large ? 'niva-card--lg' : '',
    muted ? 'niva-card--muted' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} {...props}>
      {children}
    </div>
  );
}
