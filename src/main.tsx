import { render } from "preact";
import { useState } from "preact/hooks";
import { Router, Route, type RouterOnChangeArgs } from "preact-router";
import { Home } from "./routes/home.js";
import { News } from "./routes/news.js";
import { About } from "./routes/about.js";
import { Header } from "./components/header.js";
import { Footer } from "./components/footer.js";

import "./css/index.css";

const TITLES: Record<string, string> = {
  "/": "Summarize Search | TL;DR.site",
  "/news": "Summarize News | TL;DR.site",
  "/about": "About | TL;DR.site",
};

const Main = () => {
  const [currentPath, setCurrentPath] = useState(
    typeof window !== "undefined" ? window.location.pathname : "/"
  );

  const handleRouteChange = (event: RouterOnChangeArgs) => {
    const nextPath = event.url.split("?")[0] || "/";
    setCurrentPath(nextPath);
    if (typeof document !== "undefined") {
      document.title = TITLES[nextPath] ?? "TL;DR.site";
    }
  };

  return (
    <>
      <Header currentPath={currentPath} />
      <main id="content" tabIndex={-1}>
        <Router onChange={handleRouteChange}>
          <Route path="/" component={Home} />
          <Route path="/news" component={News} />
          <Route path="/about" component={About} />
          <Route default component={Home} />
        </Router>
      </main>
      <Footer />
    </>
  );
};

const rootElement = document.getElementById("app") ?? document.body;
render(<Main />, rootElement);
