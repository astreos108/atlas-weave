import { Download } from "lucide-react";
import { CopyBoard } from "@/components/copy-board";
import { Questions } from "@/components/questions";
import { SiteFrame } from "@/components/site-frame";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { boards, pack } from "@/content/boards";
import { links } from "@/content/links";

export function Templates({ root }) {
  const steps = [
    ["Install AtlasWeave", <>In Obsidian, open Settings, then Community plugins. Find AtlasWeave, install it and enable it. <a className="link text-foreground" href={`${root}#install`}>See the steps</a>.</>],
    ["Unzip the download", "You get a folder with three boards and two short notes."],
    ["Move the folder into your vault", "Your vault is a normal folder on your computer. Obsidian then shows the new folder in its file list."],
    ["Open “Start here”", "This note links to each board. To keep the original, make a copy before you change it."],
  ];
  const questions = [
    ["Can I get only one board?", <>Yes. Download one board, or copy its text and paste it on an empty board. The link in the mechanism map needs the <a className="link text-foreground" href={`${root}templates/files/Bread%20notes.md`} download="Bread notes.md">Bread notes file</a> in the same vault.</>],
    ["Can I use these without AtlasWeave?", <>Yes. Put the text in a Mermaid code block. You see the same ideas and arrows, but the tool uses its own layout and shows frames as normal boxes.</>],
    ["Can I share or change them?", <>Yes. They use the same <a className="link text-foreground" href={links.license}>MIT license</a> as AtlasWeave.</>],
  ];
  return (
    <SiteFrame root={root}>
      <section className="wrap py-16 text-center md:py-24">
        <h1 className="mx-auto max-w-3xl text-[clamp(2.4rem,6vw,3.75rem)] leading-[1.06] font-semibold tracking-[-0.045em]">Three free boards to start with</h1>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-8 text-muted-foreground">Open one in Obsidian. Change the words and move the boxes. We do not ask for your email.</p>
        <div className="mt-7"><Button asChild size="lg"><a href={root + pack} download><Download aria-hidden="true" />Download all three</a></Button></div>
        <p className="mt-4 text-sm text-muted-foreground">ZIP file, 3 KB. To move the boxes, you need the free <a className="link text-foreground" href={links.install}>AtlasWeave plugin</a>.</p>
      </section>

      <div className="wrap grid grid-cols-1 gap-8 pb-20 md:pb-28">
        {boards.map(({ id, name, file, use, text, detail, alt, source }, index) => (
          <Card as="section" key={id} id={id} className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr]">
            <img className="h-auto w-full self-center" src={`${root}media/${id}.webp`} width="1400" height="875" loading={index ? "lazy" : "eager"} alt={alt} />
            <div className="min-w-0 border-t p-6 md:p-8 lg:border-t-0 lg:border-l">
              <h2 className="text-2xl font-semibold tracking-tight">{name}</h2>
              <p className="mt-1 font-medium">{use}</p>
              <p className="mt-4 leading-7 text-muted-foreground">{text}</p>
              <p className="mt-3 leading-7 text-muted-foreground">{detail}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild><a href={`${root}templates/files/${encodeURIComponent(file)}`} download={file}><Download aria-hidden="true" />Download<span className="sr-only"> {name}</span></a></Button>
                <CopyBoard name={name} source={source} />
              </div>
              <details>
                <summary className="inline-block cursor-pointer py-1 text-sm font-medium underline underline-offset-4">See the text</summary>
                <pre tabIndex={0} aria-label={`Text of ${file}`} className="mt-3 max-h-72 overflow-auto rounded-lg border bg-muted/50 p-4 font-mono text-[13px] leading-6"><code>{source.trimEnd()}</code></pre>
              </details>
            </div>
          </Card>
        ))}
      </div>

      <section className="border-t bg-muted/40 py-20 md:py-28">
        <div className="wrap">
          <h2 className="title mb-10 text-center">Put the boards in your vault</h2>
          <ol className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([title, text], index) => (
              <Card as="li" key={title} className="p-5">
                <span className="grid size-7 place-items-center rounded-md border text-sm font-medium" aria-hidden="true">{index + 1}</span>
                <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{text}</p>
              </Card>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t py-20 md:py-28">
        <div className="wrap">
          <h2 className="title mb-10 text-center">Questions</h2>
          <Questions items={questions} />
        </div>
      </section>
    </SiteFrame>
  );
}
