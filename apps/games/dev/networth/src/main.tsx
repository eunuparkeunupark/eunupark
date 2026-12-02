import { createRoot } from "react-dom/client";
import App from "./App";
import "./ui/theme.css";

// StrictMode는 이펙트를 두 번 실행해 AI 호출이 중복되므로 사용하지 않음
createRoot(document.getElementById("root")!).render(<App />);
