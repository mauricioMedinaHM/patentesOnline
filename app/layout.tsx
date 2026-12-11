import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/latin-800.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@fontsource/nunito-sans/latin-700.css";
import "@fontsource/nunito-sans/latin-900.css";
import "@fontsource/rajdhani/latin-600.css";
import "./game.css";

export const metadata: Metadata = {
  title: "Patentes · El juego de palabras",
  description: "Tres letras, un minuto y toda la ruta por delante. Creá una sala y jugá con amigos con las clásicas patentes argentinas.",
};

export const viewport: Viewport = { themeColor: "#79c7c5" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="es-AR"><body>{children}</body></html>;
}
