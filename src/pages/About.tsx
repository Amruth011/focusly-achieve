import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";

const About = () => {
  return (
    <>
      <Helmet>
        <title>About Focusly Achieve — Features for Tasks, Notes, Projects &amp; Habits</title>
        <meta
          name="description"
          content="Learn about Focusly Achieve — a calm productivity app for tasks, notes, projects, wishlists, habits, daily logs and reminders. Built for students and professionals."
        />
        <link rel="canonical" href="https://focusly-achieve.lovable.app/about" />
        <meta property="og:title" content="About Focusly Achieve — Calm Productivity App" />
        <meta
          property="og:description"
          content="A calm, all-in-one productivity space: tasks, notes, projects, habits and reminders."
        />
        <meta property="og:url" content="https://focusly-achieve.lovable.app/about" />
        <meta property="og:type" content="article" />
      </Helmet>

      <main className="max-w-3xl mx-auto px-6 py-12 text-foreground">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground mb-6">
          <Link to="/" className="hover:underline">Home</Link> <span aria-hidden>/</span>{" "}
          <span>About</span>
        </nav>

        <header>
          <h1 className="font-serif text-4xl mb-3">About Focusly Achieve</h1>
          <p className="text-muted-foreground text-lg">
            A calm, all-in-one productivity space for students and professionals.
          </p>
        </header>

        <section aria-label="What is Focusly Achieve" className="mt-8">
          <h2 className="font-serif text-2xl mb-2">What is Focusly Achieve?</h2>
          <p>
            Focusly Achieve is a productivity web app that brings tasks, notes, projects, wishlists,
            habits, daily logs, reminders and a focus timer into a single distraction-free workspace.
            It's designed for people who want a quieter alternative to noisy productivity tools.
          </p>
        </section>

        <section aria-label="Features" className="mt-8">
          <h2 className="font-serif text-2xl mb-2">Features</h2>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong>Tasks</strong> — priorities, due dates, projects, and a clean today view.</li>
            <li><strong>Notes &amp; Key Notes</strong> — rich notes for ideas, references and learnings.</li>
            <li><strong>Projects</strong> — progress tracking with linked tasks.</li>
            <li><strong>Wishlist</strong> — goals, ideas and things you want to do or buy.</li>
            <li><strong>Habit tracker</strong> — streaks, daily check-ins and trends.</li>
            <li><strong>Daily log</strong> — journal your day, mood and reflections.</li>
            <li><strong>Daily schedule</strong> — simple time blocking for your day.</li>
            <li><strong>Focus timer</strong> — Pomodoro-style sessions to stay in flow.</li>
            <li><strong>AI agent</strong> — plan, schedule and take quick actions with natural language.</li>
            <li><strong>Reminders &amp; notifications</strong> — gentle nudges, never spammy.</li>
          </ul>
        </section>

        <section aria-label="Who it is for" className="mt-8">
          <h2 className="font-serif text-2xl mb-2">Who it's for</h2>
          <p>
            Students juggling classes and deadlines, professionals managing projects and meetings,
            founders shipping products, and anyone who wants a single calm place to think, plan and achieve.
          </p>
        </section>

        <section aria-label="Tech and privacy" className="mt-8">
          <h2 className="font-serif text-2xl mb-2">Tech &amp; privacy</h2>
          <p>
            Focusly Achieve is a Progressive Web App built with React and Vite, backed by a secure
            cloud backend with row-level security. Sign in with Google — your data is private to you
            and syncs across devices.
          </p>
        </section>

        <section aria-label="Get started" className="mt-8">
          <h2 className="font-serif text-2xl mb-2">Get started</h2>
          <p>
            <Link to="/auth" className="underline">Sign in with Google</Link> to open your private workspace,
            or return to the <Link to="/" className="underline">home page</Link>.
          </p>
        </section>

        <footer className="mt-12 text-sm text-muted-foreground">
          <p>Made by <strong>Amruth</strong> — founder of Lumina &amp; Huntboard.</p>
        </footer>
      </main>
    </>
  );
};

export default About;
