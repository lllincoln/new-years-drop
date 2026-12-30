import { useEffect, useState } from "react";
import { answer, shouldAsk } from "./visitor";

/** Only shown where the law asks for it. */
export function Consent() {
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let gone = false;
    shouldAsk().then((ask) => !gone && setAsking(ask));
    return () => {
      gone = true;
    };
  }, []);

  if (!asking) return null;
  const choose = (yes: boolean) => {
    answer(yes);
    setAsking(false);
  };
  return (
    <section className="consent enter" aria-label="Cookies">
      <p>
        Can we use a cookie to count how many songs you pick? <a href="/privacy">Privacy</a>
      </p>
      <div>
        <button onClick={() => choose(false)}>No</button>
        <button onClick={() => choose(true)}>Yes</button>
      </div>
    </section>
  );
}
