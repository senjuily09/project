const PageHeader = ({
  title,
  subtitle,
  actions = null,
  titleClassName = 'text-xl font-bold tracking-tight text-slate-900 sm:text-2xl',
}) => {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h1 className={titleClassName}>{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
};

export default PageHeader;
