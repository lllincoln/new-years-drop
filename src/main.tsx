import "@fontsource-variable/figtree";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const { classList } = document.documentElement;
classList.remove("linked");
setTimeout(() => classList.remove("drawn"), 1000);

createRoot(document.getElementById("root")!).render(<App />);
