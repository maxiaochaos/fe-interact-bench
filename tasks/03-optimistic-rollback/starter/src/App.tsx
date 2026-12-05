export interface Item {
  id: string;
  title: string;
  likes: number;
  liked: boolean;
}

export default function App() {
  return (
    <main className="page">
      <h1>Optimistic Item Manager</h1>
      <p>Implement optimistic Like, Rename, and Delete with rollback on 500 errors.</p>
    </main>
  );
}
