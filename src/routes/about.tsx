export function About() {
  return (
    <>
      <section class="query">
        <h1>TL;DR</h1>
        <p>Summarizing things since 2023.</p>
      </section>
      <section class="result">
        <div class="result-card">
          <p>
            This site is a simple demonstration of the{" "}
            <a href="https://github.com/google/labs-prototypes" rel="noopener noreferrer">
              Breadboard
            </a>{" "}
            Google Labs project. It is intended to show how you can quickly build complex data
            processing applications that integrate with LLMs, using a simple graph file.
          </p>
          <p>
            This site hosts two different processing graphs: one which summarizes search results,
            and another which summarizes news.
          </p>
        </div>
      </section>
    </>
  );
}
