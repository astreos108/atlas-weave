import { BoardSource } from "@/components/board-source";
import { SiteFrame } from "@/components/site-frame";
import { Button } from "@/components/ui/button";
import { boards } from "@/content/boards";
import { links } from "@/content/links";

const steps = [
  ["Paste a flowchart", "Copy Mermaid from a note and paste it on a board. Each box becomes a shape you can edit. You can also start with an empty board."],
  ["Move the boxes", "Drag a box where it makes sense to you. Its arrows follow. Guides help you line things up."],
  ["Click a link", "Type [[ in a box to link a note, a heading or one paragraph. Click the link later and Obsidian opens that place."],
];

const keys = [
  ["Enter", "Start the first idea on an empty board, or edit the selected one"],
  ["Tab", "Add a connected idea"],
  ["Shift + Enter", "Add an idea beside the selected one"],
  ["Arrow keys", "Move between ideas"],
  ["R  O  D", "Place a card, a pill or a decision"],
  ["⌘ or Ctrl + D", "Duplicate the selection"],
  ["⌘ or Ctrl + 0", "Fit the board in the window"],
];

const portability = [
  ["Ideas, arrows and their labels", "Yes", "Yes"],
  ["Where you put each box", "Yes", "No. The tool picks its own layout"],
  ["Frames that move as a group", "Yes", "Shown as an ordinary box"],
  ["Links that open your notes", "Yes", "Shown as text"],
];

const questions = [
  ["Does it work on my phone?", <>No. AtlasWeave supports desktop Obsidian 1.13 or later. Mobile has not been tested.</>],
  ["Can I edit every Mermaid diagram by hand?", <>You can move the shapes in flowcharts. Sequence, class, state and ER diagrams still display, but you edit those as text. Some flowchart features, such as complex subgraphs, also stay as text.</>],
  ["Can two people edit a board at the same time?", <>No. AtlasWeave has no live collaboration.</>],
  ["Does it use AI?", <>There is no AI inside AtlasWeave. If you use an assistant, an optional local bridge lets it read and edit boards. The bridge is off until you turn it on, and reading your notes needs a second permission. Your assistant may send what it reads to its own provider. <a href={links.assistants}>Read how the bridge works</a>.</>],
  ["What happens if I rename a linked note?", <>Links on a board do not update by themselves yet. Open the box and choose the note again.</>],
  ["How large can a board be?", <>Up to 300 shapes and 1,000 connections. For more than that, link several boards together.</>],
];

export function Home({ root }) {
  const media = `${root}media/`;
  return (
    <SiteFrame root={root}>
      <section className="hero">
        <div className="wrap hero-copy">
          <h1>Think on a canvas. <span>Keep it as plain text.</span></h1>
          <div className="hero-side">
            <p>AtlasWeave is a diagram editor for Obsidian. Move your ideas around by hand, link each one to the paragraph behind it, and keep the whole board as Mermaid text in your vault.</p>
            <div className="actions">
              <Button asChild><a href={links.install}>Get it for Obsidian</a></Button>
              <Button asChild variant="outline"><a href={`${root}templates/`}>See the starter boards</a></Button>
            </div>
            <p className="terms">Free and open source. For desktop Obsidian 1.13 or later.</p>
          </div>
        </div>
        <div className="wrap hero-picture">
          <picture>
            <source media="(max-width: 640px)" srcSet={`${media}board-detail.webp`} width="1060" height="560" />
            <img
              src={`${media}board-in-obsidian.webp`}
              srcSet={`${media}board-in-obsidian-1280.webp 1280w, ${media}board-in-obsidian.webp 2400w`}
              sizes="(max-width: 1240px) 92vw, 1160px"
              width="2400"
              height="1520"
              fetchPriority="high"
              alt="A board called Fix sour coffee, open in Obsidian. Sour coffee leads to two fixes, then to a linked box called Taste again, then to a decision."
            />
          </picture>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <div className="lead">
            <h2>Move the boxes. The words stay put.</h2>
            <p>These are two saves of the same file. Moving four boxes changed one line, the layout note that AtlasWeave keeps at the end. Every idea and every arrow above it is the same.</p>
          </div>
          <BoardSource root={root} />
          <p className="footnote">The text comes from the saved file. Colour lines are hidden here, numbers are rounded, and the layout line is shortened to the boxes that moved.</p>
        </div>
      </section>

      <section id="how" className="band band-paper">
        <div className="wrap how">
          <div className="how-video">
            <video controls muted playsInline preload="metadata" poster={`${media}coffee-demo-poster.webp`} width="1600" height="1012" aria-label="Screen recording, 12 seconds, no sound. The steps are written next to it.">
              <source src={`${media}coffee-demo.mp4`} type="video/mp4" />
              <a href={`${media}coffee-demo.mp4`}>Download the recording</a>
            </video>
            <p className="footnote">Recorded in Obsidian with AtlasWeave 0.14.1. 12 seconds, no sound.</p>
          </div>
          <div>
            <h2>Paste it, move it, find your way back.</h2>
            <ol className="steps">
              {steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
            </ol>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap trail">
          <div className="lead">
            <h2>One click from the idea to its paragraph.</h2>
            <p>A diagram is short, so it leaves things out. The link in “Taste again” opens the brew log at the note from Tuesday, and Obsidian highlights the paragraph for you.</p>
          </div>
          <div className="trail-pictures">
            <img className="trail-idea" src={`${media}linked-idea.webp`} width="460" height="216" loading="lazy" alt="The box Taste again, underlined, with a link icon in its corner." />
            <svg className="trail-arrow" viewBox="0 0 120 60" aria-hidden="true"><path d="M4 30H108M96 18l14 12-14 12" /></svg>
            <picture className="trail-note">
              <source media="(max-width: 640px)" srcSet={`${media}linked-paragraph-narrow.webp`} width="1070" height="420" />
              <img src={`${media}linked-paragraph.webp`} width="1400" height="300" loading="lazy" alt="The brew log in Obsidian. The highlighted paragraph says: Two clicks finer. The brew took three minutes and tasted sweet, with no sour edge. Keep this grind." />
            </picture>
          </div>
        </div>
      </section>

      <section id="boards" className="band band-violet">
        <div className="wrap">
          <div className="lead">
            <h2>Start from a board that already works.</h2>
            <p>Three small boards to open, take apart and reuse. They are free, with no email or sign-up.</p>
          </div>
          <ul className="board-list">
            {boards.map(({ id, use, name, text, alt }) => (
              <li key={id}>
                <a href={`${root}templates/#${id}`}>
                  <img src={`${media}${id}.webp`} width="1400" height="875" loading="lazy" alt={alt} />
                  <h3>{use}</h3>
                </a>
                <p>{text}</p>
                <p className="board-name">{name}</p>
              </li>
            ))}
          </ul>
          <Button asChild><a href={`${root}templates/`}>Get the starter boards</a></Button>
        </div>
      </section>

      <section className="band">
        <div className="wrap keyboard">
          <div>
            <h2>Build a map without the mouse.</h2>
            <p>Type an idea, press Enter to keep it, then Tab for the next one. The new box is connected for you.</p>
            <p>Boards also hold tables, code and equations. You can present a board from the keyboard, or copy it as PNG or SVG.</p>
            <p><a href={links.controls}>See all the controls</a></p>
          </div>
          <dl>
            {keys.map(([key, action]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{action}</dd></div>)}
          </dl>
        </div>
      </section>

      <section id="files" className="band band-dark">
        <div className="wrap files">
          <div>
            <h2>Your board is a file you can open.</h2>
            <p>A <code>.board</code> file is Mermaid text in your vault. AtlasWeave adds a comment at the end for positions, sizes and frames. Other Mermaid tools skip that comment and draw the same ideas their own way.</p>
            <p>You edit on your own computer. There is no account and no tracking. <a href={links.privacy}>Read what AtlasWeave can access</a>.</p>
          </div>
          <table>
            <caption>What carries over to other Mermaid tools</caption>
            <thead><tr><th scope="col">Part of the board</th><th scope="col">AtlasWeave</th><th scope="col">Other tools</th></tr></thead>
            <tbody>
              {portability.map(([part, here, there]) => <tr key={part}><th scope="row">{part}</th><td>{here}</td><td>{there}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>

      <section className="band story">
        <figure className="wrap">
          <blockquote>
            <p>I built AtlasWeave because I liked making diagrams in Whimsical and Miro, and I wanted to do that where I already kept my notes. I also wanted to be able to read the connections in plain text without having to write Mermaid syntax every time I changed my mind.</p>
          </blockquote>
          <figcaption>Prasanjit Sahoo, who makes AtlasWeave</figcaption>
        </figure>
      </section>

      <section id="install" className="band band-violet">
        <div className="wrap install">
          <div>
            <h2>Install it from inside Obsidian.</h2>
            <ol className="steps">
              <li><h3>Open Community plugins</h3><p>In desktop Obsidian, go to Settings, then Community plugins. If Restricted mode is on, Obsidian asks you to turn it off first.</p></li>
              <li><h3>Find AtlasWeave</h3><p>Choose Browse and search for AtlasWeave. Select Install, then Enable.</p></li>
              <li><h3>Make a board</h3><p>Click the easel icon in the left ribbon, or run the command “New Mermaid board”.</p></li>
            </ol>
            <div className="actions"><Button asChild><a href={links.install}>Get it for Obsidian</a></Button></div>
            <p className="terms">Do you prefer to copy the files yourself? <a href={links.manual}>Follow the manual install steps</a>.</p>
          </div>
          <div className="questions">
            <h2>Before you install</h2>
            {questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}
