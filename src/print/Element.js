import { doc } from "prettier";
import {
    removeSurroundingWhitespace,
    isInlineElement,
    isOwnlineElement,
    printChildGroups,
    EXPRESSION_NEEDED,
    STRING_NEEDS_QUOTES
} from "../util/index.js";

const { group, line, hardline, softline, indent, join } = doc.builders;

const printOpeningTag = (node, path, print, options) => {
    const groupId = Symbol("opening-tag");

    const opener = "<" + node.name;
    const printedAttributes = printSeparatedList(path, print, "", "attributes");

    const openingTagEnd = [];
    if (node.selfClosing) {
        if (!options.bracketSameLine) {
            openingTagEnd.push(line);
        } else {
            openingTagEnd.push(" ");
        }
        openingTagEnd.push("/>");
    } else {
        if (!options.bracketSameLine) {
            openingTagEnd.push(softline);
        }
        openingTagEnd.push(">");
    }

    const hasAttributes = node.attributes && node.attributes.length > 0;
    if (hasAttributes) {
        return group(
            [opener, indent([line, printedAttributes]), openingTagEnd],
            { id: groupId }
        );
    }

    return group([opener, openingTagEnd], { id: groupId });
};

const printSeparatedList = (path, print, separator, attrName) => {
    return join([separator, line], path.map(print, attrName));
};

const isMarkupTemplate = node =>
    node.attributes.some(
        ({ name, value }) =>
            name?.name === "type" && /html|template/.test(value?.value)
    );

// Line breaks and spaces can change the meaning of code, so only its
// indentation is adjusted, like Prettier does for scripts it can't parse
const printRawText = text => {
    const lines = text
        .replace(/^\s*\n/, "")
        .trimEnd()
        .split("\n");
    const indentation = lines
        .map(line => line.search(/\S/))
        .filter(column => column >= 0)
        .reduce((a, b) => Math.min(a, b));
    return join(
        hardline,
        lines.map(line => line.slice(indentation))
    );
};

const printElement = (node, path, print, options) => {
    // Set a flag in case attributes contain, e.g., a FilterExpression
    node[EXPRESSION_NEEDED] = true;
    const openingGroup = group(printOpeningTag(node, path, print, options));
    node[EXPRESSION_NEEDED] = false;
    node[STRING_NEEDS_QUOTES] = false;

    if (node.selfClosing) {
        return openingGroup;
    }

    const groupElement = Symbol("element");
    node.children = removeSurroundingWhitespace(node.children);

    // For code too, because this reports the syntax errors in its Twig tags
    const childGroups = printChildGroups(node, path, print, "children");
    const closingTag = ["</", node.name, ">"];
    const result = [openingGroup];
    const isCode = node.rawText?.trim() && !isMarkupTemplate(node);
    const joinedChildren = isCode ? printRawText(node.rawText) : childGroups;
    if (isOwnlineElement(node) || isInlineElement(node)) {
        const element = [indent([softline, joinedChildren]), softline];
        result.push(element);
    } else {
        const childBlock = [];
        if (childGroups.length > 0) {
            childBlock.push(hardline);
        }
        childBlock.push(joinedChildren);
        result.push(indent(childBlock));
        if (childGroups.length > 0) {
            result.push(hardline);
        }
    }
    result.push(closingTag);

    return group(result, { id: groupElement });
};

export { printElement };
