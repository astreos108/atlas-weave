import { Download } from "lucide-react";
import { CopyBoard } from "@/components/copy-board";
import { SiteFrame } from "@/components/site-frame";
import { Button } from "@/components/ui/button";
import { boards, pack } from "@/content/boards";
import { links } from "@/content/links";

export function Templates({ root }) {
  return (
    <SiteFrame root={root}>
      <section className="hero hero-short">
        <div className="wrap hero-copy">
          <h1>Three boards to start from.</h1>
          <div className="hero-side">
            <p>Open one in Obsidian, change the words and move things around. The boards are free, with no email or sign-up.</p>
            <div className="actions">
              <Button asChild><a href={root + pack} download><Download size={18} aria-hidden="true" />Download all three</a></Button>
            </div>
            <p className="terms">ZIP file, 3 KB. You need the free <a href={links.install}>AtlasWeave plugin</a> to move the boxes.</p>
          </div>
        </div>
      </section>

      {boards.map(({ id, name, file, use, text, detail, alt, source }, index) => (
        <section key={id} id={id} className={`band board-detail ${index % 2 ? "band-paper" : ""}`}>
          <div className="wrap">
            <img src={`${root}media/${id}.webp`} width="1400" height="875" loading={index ? "lazy" : "eager"} alt={alt} />
            <div>
              <h2>{name}</h2>
              <p className="use">{use}</p>
              <p>{text}</p>
              <p>{detail}</p>
              <div className="actions">
                <Button asChild><a href={`${root}templates/files/${encodeURIComponent(file)}`} download={file}><Download size={18} aria-hidden="true" />Download<span className="sr-only"> {name}</span></a></Button>
                <CopyBoard name={name} source={source} />
              </div>
              <details>
                <summary>See the text inside</summary>
                <pre tabIndex={0} aria-label={`Text of ${file}`}><code>{source.trimEnd()}</code></pre>
              </details>
            </div>
          </div>
        </section>
      ))}

      <section className="band band-violet">
        <div className="wrap install">
          <div>
            <h2>Put the boards in your vault.</h2>
            <ol className="steps">
              <li><h3>Install AtlasWeave</h3><p>In desktop Obsidian, open Settings, then Community plugins. Search for AtlasWeave, install it and enable it. <a href={`${root}#install`}>See the steps</a>.</p></li>
              <li><h3>Unzip the download</h3><p>You get a folder called “AtlasWeave starter boards” with three boards and two short notes.</p></li>
              <li><h3>Move the folder into your vault</h3><p>Your vault is an ordinary folder on your computer. Obsidian shows the new folder in its file list.</p></li>
              <li><h3>Open “Start here”</h3><p>It links to each board. To keep the original, make a copy before you change it.</p></li>
            </ol>
          </div>
          <div className="questions">
            <h2>Good to know</h2>
            <details open><summary>I only want one board</summary><p>Download it on its own, or copy it as text and paste it on an empty board. The link in the mechanism map needs the <a href={`${root}templates/files/Bread%20notes.md`} download="Bread notes.md">Bread notes file</a> in the same vault.</p></details>
            <details><summary>Can I use these without AtlasWeave?</summary><p>Yes, as Mermaid. Copy the text into a Mermaid code block. The ideas and arrows appear, but the tool picks its own layout and frames look like ordinary boxes.</p></details>
            <details><summary>Can I share or change them?</summary><p>Yes. They use the same <a href={links.license}>MIT license</a> as AtlasWeave.</p></details>
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}
