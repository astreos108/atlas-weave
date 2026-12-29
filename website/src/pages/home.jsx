import { ArrowRight } from "lucide-react";
import { BoardSource } from "@/components/board-source";
import { Questions } from "@/components/questions";
import { SiteFrame } from "@/components/site-frame";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { boards } from "@/content/boards";
import { links } from "@/content/links";

const features = [
  ["add", "Add ideas fast", "Select a box and click a plus sign, or press Tab. The new box is connected for you.", "A selected box with plus signs on its sides and a small toolbar above it."],
  ["link", "Link to your notes", "Type [[ in a box to find a note, a heading or one paragraph.", "A list of matching notes under a box where the letters Bre were typed."],
  ["frames", "Group with frames", "Put related boxes in a frame. When you drag the frame, the boxes move with it.", "Two frames named Decided and Still open, each with two boxes."],
  ["cards", "Add tables, code and equations", "Keep the numbers and the formula next to the idea they explain.", "A small table, an equation and a code block on one board."],
  ["present", "Present a board", "Go from box to box with the arrow keys. You do not need slides.", "A board in presentation view, with previous, next and close buttons."],
  ["copy", "Copy as an image", "Copy a full board or one selection as PNG or SVG. Then paste it in another app.", "A menu with Copy as PNG and Copy as SVG."],
];

const install = [
  ["Open Community plugins", "In Obsidian on your computer, go to Settings, then Community plugins. If Restricted mode is on, turn it off."],
  ["Find AtlasWeave", "Select Browse and search for AtlasWeave. Select Install, then Enable."],
  ["Make a board", "Click the easel icon on the left, or run the command “New Mermaid board”."],
];

const portability = [
  ["Ideas, arrows and their labels", "Yes", "Yes"],
  ["Where you put each box", "Yes", "No. The tool picks its own layout"],
  ["Frames that move as a group", "Yes", "Shown as an ordinary box"],
  ["Links that open your notes", "Yes", "Shown as text"],
];

const questions = [
  ["Does it work on my phone?", <>No. You need Obsidian 1.13 or later on a computer. Mobile is not tested.</>],
  ["Can I edit every Mermaid diagram by hand?", <>You can move the shapes in flowcharts. Sequence, class, state and ER diagrams still display, but you edit those as text. Some flowchart features, such as complex subgraphs, also stay as text.</>],
  ["Can two people edit a board at the same time?", <>No. AtlasWeave has no live collaboration.</>],
  ["Does it use AI?", <>There is no AI inside AtlasWeave. If you use an assistant, an optional local bridge lets it read and edit boards. The bridge is off until you turn it on, and reading your notes needs a second permission. Your assistant may send what it reads to its own provider. <a className="link text-foreground" href={links.assistants}>Read how the bridge works</a>.</>],
  ["What happens if I rename a linked note?", <>Links on a board do not update by themselves yet. Open the box and choose the note again.</>],
  ["How large can a board be?", <>Up to 300 shapes and 1,000 connections. For more than that, link several boards together.</>],
];

function Heading({ title, children }) {
  return (
    <div className="mx-auto mb-10 max-w-2xl text-center">
      <h2 className="title">{title}</h2>
      {children && <p className="mt-3 text-lg leading-8 text-muted-foreground">{children}</p>}
    </div>
  );
}

export function Home({ root }) {
  const media = `${root}media/`;
  return (
    <SiteFrame root={root}>
      <section className="wrap pt-16 text-center md:pt-24">
        <p className="mb-5 inline-flex rounded-full border px-3 py-1 text-sm font-medium">Free and open source</p>
        <h1 className="mx-auto max-w-3xl text-[clamp(2.4rem,6vw,3.75rem)] leading-[1.06] font-semibold tracking-[-0.045em]">Think on a canvas. Keep it as plain text.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-muted-foreground">AtlasWeave is a diagram editor for Obsidian. Move your ideas by hand. Link each one to a paragraph in your notes. The full board stays in your vault as Mermaid text.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg"><a href={links.install}>Get it for Obsidian</a></Button>
          <Button asChild size="lg" variant="outline"><a href={`${root}templates/`}>See the starter boards</a></Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">For Obsidian 1.13 or later on a computer.</p>
        <Card className="mt-12 rounded-2xl shadow-lg md:mt-16">
          <picture>
            <source media="(max-width: 640px)" srcSet={`${media}hero-phone.webp`} width="780" height="600" />
            <img
              className="h-auto w-full"
              src={`${media}hero.webp`}
              srcSet={`${media}hero-1280.webp 1280w, ${media}hero.webp 2560w`}
              sizes="(max-width: 1200px) 94vw, 1152px"
              width="2560"
              height="1440"
              fetchPriority="high"
              alt="A board called Better coffee, open in Obsidian. Three tastes lead to three fixes, then to a linked box and a decision. A table of brews and an equation sit below."
            />
          </picture>
        </Card>
      </section>

      <div id="how" className="wrap grid grid-cols-1 gap-20 py-24 md:gap-28 md:py-32">
        <section className="grid grid-cols-1 items-center gap-8 md:grid-cols-[1.6fr_1fr] md:gap-14">
          <figure>
            <Card>
              <video className="h-auto w-full" controls muted playsInline preload="metadata" poster={`${media}coffee-demo-poster.webp`} width="1600" height="1012" aria-label="Screen recording, 12 seconds, no sound. It shows a paste, four moves and one click on a link.">
                <source src={`${media}coffee-demo.mp4`} type="video/mp4" />
                <a href={`${media}coffee-demo.mp4`}>Download the recording</a>
              </video>
            </Card>
            <figcaption className="mt-3 text-sm text-muted-foreground">AtlasWeave 0.14.1 in Obsidian. 12 seconds, no sound.</figcaption>
          </figure>
          <div>
            <h2 className="title">Paste a flowchart. Then move it.</h2>
            <p className="mt-4 leading-7 text-muted-foreground">Copy Mermaid from a note and paste it on a board. Each box becomes a shape that you can edit. Drag a box and its arrows follow. You can also start with an empty board.</p>
          </div>
        </section>

        <section className="grid grid-cols-1 items-center gap-8 md:grid-cols-[1fr_1.6fr] md:gap-14">
          <div>
            <h2 className="title">Click an idea to open its paragraph.</h2>
            <p className="mt-4 leading-7 text-muted-foreground">A diagram is short. Your notes have the details. In this board, “Taste again” links to one paragraph in the brew log. Click it, and Obsidian opens the note and highlights that paragraph.</p>
          </div>
          <Card className="grid grid-cols-1 gap-5 p-5 sm:p-8">
            <img className="h-auto w-56 max-w-full" src={`${media}linked-idea.webp`} width="460" height="216" loading="lazy" alt="The box Taste again, underlined, with a link icon in its corner." />
            <picture className="w-full border-t pt-5">
              <source media="(max-width: 640px)" srcSet={`${media}linked-paragraph-narrow.webp`} width="1070" height="420" />
              <img className="h-auto w-full" src={`${media}linked-paragraph.webp`} width="1400" height="300" loading="lazy" alt="The brew log in Obsidian. The highlighted paragraph says: Two clicks finer. The brew took three minutes and tasted sweet, with no sour edge. Keep this grind." />
            </picture>
          </Card>
        </section>

        <section>
          <Heading title={<>Move the boxes.<br />The words stay the same.</>}>These are two saves of one file. Four boxes moved, and one line changed. That line is the layout note at the end of the file.</Heading>
          <BoardSource root={root} />
          <p className="mt-3 text-sm leading-6 text-muted-foreground">This is the text from the saved file. We hide the color lines, round the numbers and show only the boxes that moved.</p>
        </section>
      </div>

      <section className="border-y bg-muted/40 py-20 md:py-28">
        <div className="wrap">
          <Heading title="The tools you need to make a clear map" />
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([id, name, text, alt]) => (
              <Card as="li" key={id}>
                <img className="h-auto w-full border-b" src={`${media}feature-${id}.webp`} width="840" height="525" loading="lazy" alt={alt} />
                <div className="p-5">
                  <h3 className="font-semibold tracking-tight">{name}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{text}</p>
                </div>
              </Card>
            ))}
          </ul>
          <p className="mt-8 text-center"><a className="link" href={links.controls}>See all the controls and keys</a></p>
        </div>
      </section>

      <section id="boards" className="wrap py-20 md:py-28">
        <Heading title="Start with a board that is ready">Three small boards that you can open and change. They are free. We do not ask for your email.</Heading>
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {boards.map(({ id, use, name, text, alt }) => (
            <Card as="li" key={id} className="relative transition-shadow hover:shadow-md">
              <img className="h-auto w-full border-b" src={`${media}${id}.webp`} width="1400" height="875" loading="lazy" alt={alt} />
              <div className="p-5">
                <p className="text-sm text-muted-foreground">{name}</p>
                <h3 className="mt-1 font-semibold tracking-tight"><a className="after:absolute after:inset-0" href={`${root}templates/#${id}`}>{use}</a></h3>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{text}</p>
              </div>
            </Card>
          ))}
        </ul>
        <div className="mt-8 text-center"><Button asChild size="lg"><a href={`${root}templates/`}>Get the starter boards<ArrowRight aria-hidden="true" /></a></Button></div>
      </section>

      <section id="files" className="border-t py-20 md:py-28">
        <div className="wrap grid grid-cols-1 items-center gap-10 md:grid-cols-[1fr_1.3fr] md:gap-16">
          <div>
            <h2 className="title">Your board is a file in your vault.</h2>
            <p className="mt-4 leading-7 text-muted-foreground">A <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground">.board</code> file is Mermaid text. AtlasWeave adds one comment at the end for positions, sizes and frames. Other Mermaid tools ignore that comment and use their own layout.</p>
            <p className="mt-4 leading-7 text-muted-foreground">There is no account and no tracking. <a className="link text-foreground" href={links.privacy}>Read what AtlasWeave can access</a>.</p>
          </div>
          <Card>
            <table className="w-full text-left text-sm">
              <caption className="border-b bg-muted/50 px-4 py-3 text-left font-medium sm:px-5">What other Mermaid tools keep</caption>
              <thead><tr className="border-b text-muted-foreground">{["Part of the board", "AtlasWeave", "Other tools"].map((name) => <th key={name} scope="col" className="px-4 py-3 font-medium sm:px-5">{name}</th>)}</tr></thead>
              <tbody>
                {portability.map(([part, here, there]) => <tr key={part} className="border-b align-top last:border-0"><th scope="row" className="px-4 py-3 font-medium sm:px-5">{part}</th><td className="px-4 py-3 sm:px-5">{here}</td><td className="px-4 py-3 sm:px-5">{there}</td></tr>)}
              </tbody>
            </table>
          </Card>
        </div>
      </section>

      <section className="border-t py-20 md:py-28">
        <figure className="wrap max-w-3xl text-center">
          <blockquote className="text-[clamp(1.25rem,2.4vw,1.6rem)] leading-normal font-medium tracking-tight">
            <p>“I built AtlasWeave because I liked making diagrams in Whimsical and Miro, and I wanted to do that where I already kept my notes. I also wanted to be able to read the connections in plain text without having to write Mermaid syntax every time I changed my mind.”</p>
          </blockquote>
          <figcaption className="mt-5 text-sm text-muted-foreground">Prasanjit Sahoo, who makes AtlasWeave</figcaption>
        </figure>
      </section>

      <section className="border-t py-20 md:py-28">
        <div className="wrap">
          <Heading title="Questions" />
          <Questions items={questions} />
        </div>
      </section>

      <section id="install" className="border-t bg-muted/40 py-20 md:py-28">
        <div className="wrap">
          <div className="text-center"><img className="mx-auto mb-6 rounded-3xl border bg-background p-2 shadow-sm" src={`${root}icon.svg`} width="104" height="104" loading="lazy" alt="The AtlasWeave icon: a figure made of boxes and arrows that carries a crystal." /></div>
          <Heading title="Install it in Obsidian" />
          <ol className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {install.map(([name, text], index) => (
              <Card as="li" key={name} className="p-5">
                <span className="grid size-7 place-items-center rounded-md border text-sm font-medium" aria-hidden="true">{index + 1}</span>
                <h3 className="mt-4 font-semibold tracking-tight">{name}</h3>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{text}</p>
              </Card>
            ))}
          </ol>
          <div className="mt-8 text-center">
            <Button asChild size="lg"><a href={links.install}>Get it for Obsidian</a></Button>
            <p className="mt-4 text-sm text-muted-foreground">You can also <a className="link text-foreground" href={links.manual}>install the files by hand</a>.</p>
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}
