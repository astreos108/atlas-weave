import pasted from "@/content/coffee-pasted.board?raw";
import arranged from "@/content/coffee-arranged.board?raw";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const views = [
  { id: "pasted", label: "Just pasted", source: pasted, alt: "The coffee flowchart as it arrives. The boxes sit close together." },
  { id: "arranged", label: "After moving four boxes", source: arranged, alt: "The same coffee flowchart after four boxes were moved. Each path now has room." },
];

const LAYOUT = "%% board-layout: ";

// Both panels show the saved file. Colour lines are folded and the long layout line is cut to the boxes that moved.
function readable(source) {
  const lines = source.trimEnd().split("\n");
  const layout = JSON.parse(lines.at(-1).trim().slice(LAYOUT.length)).nodes;
  const place = (id) => `"${id}":{"x":${Math.round(layout[id].x)},"y":${Math.round(layout[id].y)}, … }`;
  return {
    graph: lines.filter((line) => !/^\s*(style|%%)/.test(line)).join("\n"),
    layout: `  ${LAYOUT}{ …\n     ${["n2", "n3", "n6", "n7"].map(place).join("\n     ")}`,
  };
}

export function BoardSource({ root }) {
  return (
    <Tabs defaultValue="arranged" className="board-source">
      <TabsList aria-label="Coffee board, before and after">
        {views.map(({ id, label }) => <TabsTrigger key={id} value={id}>{label}</TabsTrigger>)}
      </TabsList>
      {views.map(({ id, source, alt }) => {
        const { graph, layout } = readable(source);
        return (
          <TabsContent key={id} value={id}>
            <div className="board-scroll" tabIndex={0} role="group" aria-label="Board picture">
              <img src={`${root}media/coffee-${id}.webp`} width="1812" height="620" alt={alt} />
            </div>
            <div className="source-panel">
              <p className="source-name">Fix sour coffee.board</p>
              <pre tabIndex={0} aria-label="Text of the board file"><code><span>{graph}{"\n"}</span><mark>{layout}</mark></code></pre>
            </div>
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
