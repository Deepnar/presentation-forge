import { Component } from "react";
import { Button, Empty } from "./ui.jsx";

// A page whose code changed under it (a new version, or an edit while the app
// runs in development) cannot be drawn again without loading it afresh.
const STALE = /module|dynamically imported|chunk|Hooks|reading 'use/i;
const RELOADED = "forge.reloaded";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("ErrorBoundary caught", error, info);
    if (!STALE.test(error?.message ?? "")) return;
    // Once by itself, and no more than once a minute: a real fault must show.
    const last = Number(sessionStorage.getItem(RELOADED) ?? 0);
    if (Date.now() - last > 60000) { sessionStorage.setItem(RELOADED, String(Date.now())); window.location.reload(); }
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" className="grid h-full min-h-[60vh] place-items-center p-8">
        <Empty title="This page could not be shown" hint="Your work is saved. Loading the page again usually fixes it."
          action={(
            <div className="space-y-5">
              <div className="flex justify-center gap-2">
                <Button variant="primary" onClick={() => window.location.reload()}>Load again</Button>
                <Button variant="outline" onClick={() => { this.setState({ error: null }); window.location.hash = "#/projects"; }}>Go to projects</Button>
              </div>
              <details className="mx-auto max-w-md text-ui text-fg-muted"><summary className="cursor-pointer">What happened</summary><p className="mt-2 break-words">{String(error?.message ?? error)}</p></details>
            </div>
          )} />
      </div>
    );
  }
}
