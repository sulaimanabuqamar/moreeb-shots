"use client";
// iOS building blocks, after Apple's Human Interface Guidelines: a navigation bar whose large title collapses into it on
// scroll, a floating translucent tab bar (navigation only), inset grouped lists, switches, segmented controls,
// bottom sheets with a grabber, alerts and action sheets.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT, type T } from "@/lib/i18n";

// Strings passed to these components are translated here, so screens pass plain English.
const tx = (t: T, v: React.ReactNode) => (typeof v === "string" ? t(v) : v);

// ---------- icons (simple line icons, 1.8 pt strokes) ----------
const I = ({ d, size = 24 }: { d: React.ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
export const Icons = {
  dune: <I d={<><path d="M2 18c3-5 6-8 10-8s7 3 10 8" /><path d="M7 14l3-1.5" /><circle cx="17" cy="6" r="2" /></>} />,
  album: <I d={<><rect x="3" y="6" width="15" height="14" rx="2.5" /><path d="M7 3h11.5A2.5 2.5 0 0 1 21 5.5V17" /><path d="M3 16l4-4 3.5 3.5L13 13l5 5" /></>} />,
  calendar: <I d={<><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>} />,
  camera: <I d={<><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.8l1.4-2h4.6l1.4 2h1.8A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" /><circle cx="12" cy="12.5" r="3.5" /></>} />,
  wallet: <I d={<><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18M16 15h2" /></>} />,
  chart: <I d={<><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></>} />,
  people: <I d={<><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.8-3.3 3.2-5 6-5s5.2 1.7 6 5" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14c1.6.6 2.6 2.2 3 5" /></>} />,
  car: <I d={<><path d="M5 16V12l2-5h10l2 5v4" /><path d="M3 16h18v2.5H3zM5 12h14" /><circle cx="7.5" cy="18.5" r="1.5" /><circle cx="16.5" cy="18.5" r="1.5" /></>} />,
  bubble: <I d={<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z" /></>} />,
  more: <I d={<><circle cx="6" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18" cy="12" r="1.2" /></>} />,
  check: <I size={20} d={<path d="M5 12.5l4.5 4.5L19 7.5" />} />,
  ellipsis: <I size={22} d={<><circle cx="12" cy="12" r="9" /><circle cx="8" cy="12" r="0.8" /><circle cx="12" cy="12" r="0.8" /><circle cx="16" cy="12" r="0.8" /></>} />,
};

export function Chevron() {
  return (
    <svg className="ios-chevron" width="8" height="14" viewBox="0 0 8 14" aria-hidden="true">
      <path d="M1.5 1.5L6.5 7l-5 5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ---------- tab bars ----------
type Tab = [href: string, label: string, icon: React.ReactNode, match: (p: string) => boolean];
const TABS: Record<"driver" | "photographer", Tab[]> = {
  driver: [
    ["/driver", "Climb", Icons.dune, (p) => p === "/driver" || p.startsWith("/driver/") || p.startsWith("/c/")],
    ["/album", "Album", Icons.album, (p) => p.startsWith("/album")],
    ["/book", "Book", Icons.calendar, (p) => p.startsWith("/book")],
  ],
  photographer: [
    ["/photographer", "Shoot", Icons.camera, (p) => p.startsWith("/photographer")],
    ["/ledger", "Earnings", Icons.wallet, (p) => p.startsWith("/ledger")],
  ],
};

export function TabBar({ which }: { which: "driver" | "photographer" }) {
  // Read on the client (no usePathname: with cacheComponents it held /c/[code] on its placeholder, ledger rule 7).
  const [path, setPath] = useState("");
  const t = useT();
  useEffect(() => setPath(window.location.pathname), []);
  return (
    <nav className="ios-tabbar" aria-label={t("Tabs")}>
      {TABS[which].map(([href, label, icon, match]) => (
        <Link key={href} href={href} className="ios-tab" aria-current={match(path) ? "page" : undefined}>
          {icon}
          <span>{t(label)}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Tab bar for in-page sections (admin): same look, buttons instead of links. */
export function TabButtons<K extends string>({ tabs, value, onChange }: { tabs: [K, string, React.ReactNode][]; value: K; onChange: (v: K) => void }) {
  return (
    <nav className="ios-tabbar" aria-label="Tabs">
      {tabs.map(([v, label, icon]) => (
        <button key={v} className="ios-tab" style={{ minWidth: 64 }} aria-current={value === v ? "page" : undefined} onClick={() => onChange(v)}>
          {icon}
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

// ---------- the screen: nav bar + large title ----------
function parentOf(path: string) {
  if (path.startsWith("/driver/")) return "/driver";
  if (path.startsWith("/photographer/")) return "/photographer";
  if (path.startsWith("/c/")) return "/driver";
  return "/";
}

export function BackButton({ label = "Back", onClick }: { label?: string; onClick?: () => void }) {
  const router = useRouter();
  const t = useT();
  return (
    <button
      type="button"
      onClick={
        onClick ??
        (() => {
          const sameSite = document.referrer && new URL(document.referrer).origin === window.location.origin;
          if (sameSite && window.history.length > 1) router.back();
          else router.push(parentOf(window.location.pathname));
        })
      }
      className="ios-plain justify-self-start gap-1 pr-2 pl-1"
    >
      <svg className="ios-back-chevron" width="13" height="21" viewBox="0 0 13 21" aria-hidden="true">
        <path d="M10.5 2L2.5 10.5l8 8.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="max-w-[30vw] truncate">{t(label)}</span>
    </button>
  );
}

export function Page({
  title,
  back,
  backLabel,
  onBack,
  trailing,
  tabs,
  large = true,
  children,
}: {
  title: string;
  back?: boolean;
  backLabel?: string;
  onBack?: () => void;
  trailing?: React.ReactNode;
  tabs?: "driver" | "photographer";
  large?: boolean;
  children: React.ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);
  const t = useT();
  title = t(title);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 30);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <>
      <header className={`ios-nav ${scrolled ? "is-scrolled" : ""} ${large ? "" : "always"}`}>
        <div className="ios-nav-row">
          <div className="justify-self-start">{back || onBack ? <BackButton label={backLabel} onClick={onBack} /> : null}</div>
          <span className="ios-nav-title" aria-hidden={large}>
            {title}
          </span>
          <div className="flex justify-self-end">{trailing}</div>
        </div>
      </header>
      <main className={`ios-content ${tabs ? "has-tabs" : ""}`}>
        {large && <h1 className="ios-large-title t-large">{title}</h1>}
        {!large && <h1 className="sr-only">{title}</h1>}
        {children}
      </main>
      {tabs && <TabBar which={tabs} />}
    </>
  );
}

// ---------- grouped lists ----------
export function Section({
  header,
  footer,
  prominent,
  children,
  className = "",
  plain,
}: {
  header?: React.ReactNode;
  footer?: React.ReactNode;
  prominent?: boolean;
  children?: React.ReactNode;
  className?: string;
  plain?: boolean;
}) {
  const t = useT();
  header = tx(t, header);
  footer = tx(t, footer);
  return (
    <section className={`ios-section ${className}`}>
      {header && <h2 className={`ios-section-header ${prominent ? "prominent" : ""}`}>{header}</h2>}
      {children !== undefined && children !== null && children !== false && !(Array.isArray(children) && children.length === 0) && (plain ? children : <div className="ios-group">{children}</div>)}
      {footer && <div className="ios-section-footer">{footer}</div>}
    </section>
  );
}

type RowProps = {
  label?: React.ReactNode;
  sub?: React.ReactNode;
  detail?: React.ReactNode;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  chevron?: boolean;
  tone?: "tinted" | "destructive";
  centered?: boolean;
  disabled?: boolean;
  pressed?: boolean;
  checked?: boolean;
  children?: React.ReactNode;
  className?: string;
};
export function Row({ label, sub, detail, icon, trailing, href, external, onClick, chevron, tone, centered, disabled, pressed, checked, children, className = "" }: RowProps) {
  const t = useT();
  label = tx(t, label);
  sub = tx(t, sub);
  detail = tx(t, detail);
  const cls = `ios-row ${tone ?? ""} ${centered ? "centered" : ""} ${icon ? "indent-icon" : ""} ${className}`;
  const inner = (
    <>
      {icon && <span className="flex size-7 shrink-0 items-center justify-center text-tint">{icon}</span>}
      {(label || sub) && (
        <span className={centered ? "" : "ios-row-main"}>
          {label && <span className="block">{label}</span>}
          {sub && <span className="ios-row-sub block">{sub}</span>}
        </span>
      )}
      {children}
      {detail != null && <span className="ios-row-detail">{detail}</span>}
      {trailing}
      {checked && <span className="shrink-0 text-tint">{Icons.check}</span>}
      {(chevron ?? !!href) && !external && <Chevron />}
    </>
  );
  if (href)
    return external ? (
      <a href={href} className={cls} onClick={onClick}>
        {inner}
      </a>
    ) : (
      <Link href={href} className={cls} onClick={onClick}>
        {inner}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className={cls} onClick={onClick} disabled={disabled} aria-pressed={pressed}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

/** A text field row: a label on the left and the field filling the rest. */
export function FieldRow({ label, id, code, placeholder, ...rest }: { label: string; id: string; code?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  const t = useT();
  return (
    <label htmlFor={id} className="ios-row">
      <span className="ios-field-label">{t(label)}</span>
      <input id={id} className={`ios-input ${code ? "code" : ""}`} placeholder={placeholder && !code ? t(placeholder) : placeholder} {...rest} />
    </label>
  );
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const t = useT();
  return <button type="button" role="switch" aria-checked={on} aria-label={t(label)} disabled={disabled} onClick={() => onChange(!on)} className="ios-switch" />;
}

export function Segmented<V extends string | number | boolean>({ options, value, onChange, label }: { options: [V, string][]; value: V | null; onChange: (v: V) => void; label: string }) {
  const t = useT();
  return (
    <div className="ios-seg" role="group" aria-label={t(label)}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {t(text)}
        </button>
      ))}
    </div>
  );
}

// ---------- sheets ----------
export function Sheet({
  title,
  onClose,
  closeLabel = "Close",
  trailing,
  children,
  locked,
  privateData,
}: {
  title?: string;
  onClose?: () => void;
  closeLabel?: string;
  trailing?: React.ReactNode;
  children: React.ReactNode;
  locked?: boolean;
  privateData?: boolean;
}) {
  const t = useT();
  title = title && t(title);
  closeLabel = t(closeLabel);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div className="ios-dim" onClick={locked || !onClose ? undefined : onClose}>
      <div className="ios-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} {...(privateData ? { "data-beta-private": "" } : {})}>
        <div className="ios-grabber" aria-hidden="true">
          <span />
        </div>
        <div className="ios-sheet-bar">
          <div className="justify-self-start">
            {onClose && (
              <button type="button" className="ios-plain px-2" onClick={onClose} disabled={locked}>
                {closeLabel}
              </button>
            )}
          </div>
          <span className="t-headline">{title}</span>
          <div className="justify-self-end">{trailing}</div>
        </div>
        {children}
      </div>
    </div>
  );
}

export type AlertAction = { label: string; style?: "cancel" | "destructive" | "default"; onPress: () => void };
export function Alert({ title, message, actions }: { title: string; message?: string; actions: AlertAction[] }) {
  const t = useT();
  title = t(title);
  message = message && t(message);
  return (
    <div className="ios-dim ios-alert-dim" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="ios-alert">
        <div className="ios-alert-body">
          <p className="t-headline">{title}</p>
          {message && <p className="t-foot mt-1">{message}</p>}
        </div>
        <div className={`ios-alert-actions ${actions.length > 2 ? "stacked" : ""}`}>
          {actions.map((a) => (
            <button key={a.label} type="button" className={a.style === "cancel" ? "bold" : a.style === "destructive" ? "destructive" : ""} onClick={a.onPress}>
              {t(a.label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ActionSheet({ title, actions, onCancel }: { title?: string; actions: AlertAction[]; onCancel: () => void }) {
  const t = useT();
  title = title && t(title);
  return (
    <div className="ios-dim" onClick={onCancel}>
      <div className="ios-actions" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="ios-actions-group">
          {title && <p className="ios-actions-title">{title}</p>}
          {actions.map((a) => (
            <button key={a.label} type="button" className={a.style === "destructive" ? "destructive" : ""} onClick={a.onPress}>
              {t(a.label)}
            </button>
          ))}
        </div>
        <button type="button" className="ios-actions-cancel" onClick={onCancel}>
          {t("Cancel")}
        </button>
      </div>
    </div>
  );
}

/** A small row you tap to open the detail inside. */
export function Disclosure({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  const t = useT();
  label = tx(t, label);
  return (
    <details className="ios-disclosure ios-group">
      <summary className="ios-row">
        <span className="ios-row-main">{label}</span>
        <Chevron />
      </summary>
      <div className="px-4 pb-3">{children}</div>
    </details>
  );
}
