import { useEffect, useState } from "react";
import { Quote } from "lucide-react";
import { Button } from "@/components/ui/button";

const quotes: { text: string; author: string }[] = [
  { text: "The best way to predict the future is to invent it.", author: "Alan Kay" },
  { text: "Stay hungry, stay foolish.", author: "Steve Jobs" },
  { text: "Innovation distinguishes between a leader and a follower.", author: "Steve Jobs" },
  { text: "Software is eating the world.", author: "Marc Andreessen" },
  { text: "Move fast and break things.", author: "Mark Zuckerberg" },
  { text: "The science of today is the technology of tomorrow.", author: "Edward Teller" },
  { text: "Any sufficiently advanced technology is indistinguishable from magic.", author: "Arthur C. Clarke" },
  { text: "Machines take me by surprise with great frequency.", author: "Alan Turing" },
  { text: "A computer would deserve to be called intelligent if it could deceive a human into believing it was human.", author: "Alan Turing" },
  { text: "Artificial intelligence is the new electricity.", author: "Andrew Ng" },
  { text: "By far, the greatest danger of AI is that people conclude too early that they understand it.", author: "Eliezer Yudkowsky" },
  { text: "AI is likely to be either the best or worst thing to happen to humanity.", author: "Stephen Hawking" },
  { text: "The development of full artificial intelligence could spell the end of the human race… or be the most important event in our history.", author: "Stephen Hawking" },
  { text: "Some people call this artificial intelligence, but the reality is this technology will enhance us.", author: "Ginni Rometty" },
  { text: "It's not a faith in technology. It's faith in people.", author: "Steve Jobs" },
  { text: "The real problem is not whether machines think but whether men do.", author: "B. F. Skinner" },
  { text: "We are stuck with technology when what we really want is just stuff that works.", author: "Douglas Adams" },
  { text: "Programs must be written for people to read, and only incidentally for machines to execute.", author: "Harold Abelson" },
  { text: "Talk is cheap. Show me the code.", author: "Linus Torvalds" },
  { text: "First, solve the problem. Then, write the code.", author: "John Johnson" },
];

export function QuoteBanner() {
  const [i, setI] = useState(() => Math.floor(Math.random() * quotes.length));

  useEffect(() => {
    const id = setInterval(() => {
      setI((prev) => (prev + 1) % quotes.length);
    }, 12000);
    return () => clearInterval(id);
  }, []);

  const q = quotes[i];

  return (
    <Button variant="ghost"
      onClick={() => setI((prev) => (prev + 1) % quotes.length)}
      className="group h-auto w-full justify-start whitespace-normal text-left mb-6 rounded-lg border-l-2 border-primary bg-accent/40 p-4 md:p-5 transition-soft"
      aria-label="Next quote"
    >
      <div key={i} className="flex gap-4 items-start animate-fade-in">
        <Quote className="w-6 h-6 shrink-0 text-primary mt-1" />
        <div>
          <p className="font-serif text-base leading-relaxed text-foreground">
            “{q.text}”
          </p>
          <p className="mt-2 text-sm text-muted-foreground">— {q.author}</p>
        </div>
      </div>
    </Button>
  );
}
