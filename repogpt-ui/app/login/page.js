import BrandShell from "@/components/brand/BrandShell";
import LoginClient from "@/components/login/LoginClient";

export const metadata = {
  title: "Sign in",
  description:
    "Sign in to RepoGPT with GitHub OAuth to access your notebooks and source-grounded citations.",
};

export default function LoginPage() {
  return (
    <BrandShell>
      <LoginClient />
    </BrandShell>
  );
}
