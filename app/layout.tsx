import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";
import { EditorProvider } from "@/components/EditorProvider";
import { SessionProvider } from "@/components/SessionContext";
import { ChatPanel } from "@/components/ChatPanel";

export const metadata: Metadata = {
  title: "Manuscrito Editor",
  description: "Read and edit your manuscripts with AI",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className="dark">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Lora:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-zinc-950 text-zinc-100 font-sans antialiased">
        <EditorProvider>
          <SessionProvider>
            <div className="flex h-screen overflow-hidden">
              <Sidebar />
              <ChatPanel />
              <main className="flex-1 overflow-y-auto">{children}</main>
            </div>
          </SessionProvider>
        </EditorProvider>
      </body>
    </html>
  );
}
