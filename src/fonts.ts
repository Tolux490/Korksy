import { loadFont as loadDisplay } from "@remotion/google-fonts/FunnelDisplay";
import { loadFont as loadSans } from "@remotion/google-fonts/FunnelSans";

/**
 * Funnel Display (nagłówki) i Funnel Sans (tekst), jak na stronie. @remotion/google-fonts sam wstrzymuje
 * render, dopóki fonty się nie wczytają. latin-ext = polskie znaki.
 */
loadDisplay("normal", { weights: ["500", "600", "700"], subsets: ["latin", "latin-ext"] });
loadSans("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin", "latin-ext"] });
