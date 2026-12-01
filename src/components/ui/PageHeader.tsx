import React from 'react';

interface PageHeaderProps {
    icon?: React.ReactNode;
    title: string;
    subtitle?: React.ReactNode;
    badge?: string;
    actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
    icon,
    title,
    subtitle,
    badge,
    actions,
}) => {
    return (
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-border/70">
            <div className="flex items-start gap-3.5 min-w-0">
                {icon && (
                    <div className="p-2.5 rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0 mt-0.5">
                        {icon}
                    </div>
                )}
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="font-display text-2xl font-bold text-foreground tracking-tight truncate">
                            {title}
                        </h1>
                        {badge && (
                            <span className="badge-pill bg-primary/10 text-primary border border-primary/20 uppercase">
                                {badge}
                            </span>
                        )}
                    </div>
                    {subtitle && (
                        <p className="text-sm text-secondary mt-0.5 leading-relaxed">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>
            {actions && (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {actions}
                </div>
            )}
        </header>
    );
};
