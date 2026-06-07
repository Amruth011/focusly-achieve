import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
    const prevTitle = document.title;
    document.title = "Page Not Found · Focusly Achieve";

    const setMeta = (selector: string, attr: string, name: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      const prev = el.getAttribute("content");
      el.setAttribute("content", content);
      return { el, prev };
    };

    const desc = setMeta('meta[name="description"]', "name", "description", "The page you're looking for doesn't exist. Return to Focusly Achieve to manage your tasks, notes, and projects.");
    const ogTitle = setMeta('meta[property="og:title"]', "property", "og:title", "Page Not Found · Focusly Achieve");
    const ogDesc = setMeta('meta[property="og:description"]', "property", "og:description", "This Focusly Achieve page couldn't be found.");

    return () => {
      document.title = prevTitle;
      if (desc.prev !== null) desc.el.setAttribute("content", desc.prev);
      if (ogTitle.prev !== null) ogTitle.el.setAttribute("content", ogTitle.prev);
      if (ogDesc.prev !== null) ogDesc.el.setAttribute("content", ogDesc.prev);
    };
  }, [location.pathname]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404 — Page not found</h1>
        <p className="mb-4 text-xl text-muted-foreground">We couldn't find that page in your Focusly Achieve workspace.</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          Return to Home
        </a>
      </div>
    </main>
  );
};

export default NotFound;
