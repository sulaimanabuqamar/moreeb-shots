// Re-mounts on every navigation, giving each screen the same short entrance.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
