import NotebookWorkspace from "@/components/notebooks/NotebookWorkspace";

export const metadata = {
  title: "Notebook Workspace — RepoGPT",
  description: "Explore sources, messages, and studio notes in RepoGPT.",
};

export default async function NotebookDetailPage({ params }) {
  const { id } = await params;
  return <NotebookWorkspace notebookId={id} />;
}
