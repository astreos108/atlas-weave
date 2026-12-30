import mechanism from "../../public/templates/files/Mechanism map.board?raw";
import project from "../../public/templates/files/Project map.board?raw";
import decision from "../../public/templates/files/Decision flowchart.board?raw";

export const pack = "templates/atlasweave-starter-boards.zip";

export const boards = [
  {
    id: "mechanism-map",
    name: "Mechanism map",
    file: "Mechanism map.board",
    use: "Explain how something works",
    text: "Two causes meet and produce one result. Use it for a study topic, a biology pathway or a system at work.",
    detail: "The example shows why bread rises. One box links to the paragraph behind it in the Bread notes file, so you can see how a source link works.",
    alt: "A board that explains why bread rises. Yeast makes gas, kneading makes a gluten net, the net traps the gas and the dough rises.",
    source: mechanism,
  },
  {
    id: "project-map",
    name: "Project map",
    file: "Project map.board",
    use: "Leave a meeting with a clear picture",
    text: "Sort what people said into three frames: decided, still open and next steps. Keep the goal beside them.",
    detail: "The example plans a community garden. Drag the title of a frame and everything inside moves with it.",
    alt: "A board for a community garden project. A goal points to three frames named Decided, Still open and Next steps.",
    source: project,
  },
  {
    id: "decision-flowchart",
    name: "Decision flowchart",
    file: "Decision flowchart.board",
    use: "Make the same decision the same way",
    text: "Write down the questions you ask each time. Follow the arrows when the next request comes in.",
    detail: "The example handles a new request. Change the two questions to fit your own work and add a branch with the Tab key.",
    alt: "A flowchart for a new request. Two yes or no questions lead to Do it now, Put it on the later list or Pick the smallest useful piece.",
    source: decision,
  },
];
