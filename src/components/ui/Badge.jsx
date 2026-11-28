export function Badge({ children, variant = 'city', className = '', ...props }) {
  return (
    <span className={`niva-badge niva-badge--${variant} ${className}`.trim()} {...props}>
      {children}
    </span>
  );
}
