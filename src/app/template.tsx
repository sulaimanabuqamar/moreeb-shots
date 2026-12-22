// Screens change without a fade: iOS moves between screens, it doesn't dissolve them.
export default function Template({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
