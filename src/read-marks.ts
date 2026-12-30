/** Dibuja en el HUD las marcas «E», reutilizando los mismos nodos en cada cuadro. */
export function createReadMarks(container: HTMLElement): (marks: readonly { x: number; y: number }[]) => void {
    const nodes: HTMLElement[] = [];
    return (marks) => {
        while (nodes.length < marks.length) {
            const node = document.createElement('span');
            node.className = 'read-mark';
            node.textContent = 'E';
            container.append(node);
            nodes.push(node);
        }
        for (const [index, node] of nodes.entries()) {
            const mark = marks[index];
            node.hidden = !mark;
            if (mark) node.style.transform = `translate(${mark.x}px, ${mark.y}px)`;
        }
    };
}
