import React, { useState, useMemo } from "react";
import { Idea } from "../types";
import { Sparkles, HelpCircle, FileText, Tag, Layers, RefreshCw } from "lucide-react";

interface GraphTabProps {
  ideas: Idea[];
  onSelectIdea: (ideaId: string) => void;
}

interface Node {
  id: string;
  label: string;
  type: "root" | "category" | "tag";
  x: number;
  y: number;
  size: number;
  color: string;
}

interface Link {
  sourceId: string;
  targetId: string;
}

export default function GraphTab({ ideas, onSelectIdea }: GraphTabProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  // Filter out completed ideas unless toggled
  const visibleIdeas = useMemo(() => {
    return ideas.filter((i) => showCompleted || !i.isCompleted);
  }, [ideas, showCompleted]);

  // Derive Graph data structure
  const graphData = useMemo(() => {
    const nodes: Node[] = [];
    const links: Link[] = [];

    // 1. Central Root Node
    const rootId = "root_palace";
    nodes.push({
      id: rootId,
      label: "My Stream",
      type: "root",
      x: 180,
      y: 180,
      size: 26,
      color: "#2dd4bf", // teal-400
    });

    // 2. Extract Category hubs
    const categoriesMap = new Map<string, number>();
    const tagsMap = new Map<string, string[]>(); // tag -> categories it appears in

    visibleIdeas.forEach((idea) => {
      categoriesMap.set(idea.category, (categoriesMap.get(idea.category) || 0) + 1);
      idea.tags.forEach((tag) => {
        const canonicalTag = tag.toLowerCase().trim();
        if (!tagsMap.has(canonicalTag)) {
          tagsMap.set(canonicalTag, []);
        }
        if (!tagsMap.get(canonicalTag)!.includes(idea.category)) {
          tagsMap.get(canonicalTag)!.push(idea.category);
        }
      });
    });

    // Angle distributors
    let categoryIndex = 0;
    const catList = Array.from(categoriesMap.entries());
    const totalCategories = catList.length;

    catList.forEach(([cat, count]) => {
      // Position category node on an inner orbit (radius = 75px)
      const angle = (categoryIndex / (totalCategories || 1)) * 2 * Math.PI;
      const radius = 70;
      const x = 180 + radius * Math.cos(angle);
      const y = 180 + radius * Math.sin(angle);
      const catId = `cat_${cat}`;

      nodes.push({
        id: catId,
        label: cat,
        type: "category",
        x,
        y,
        size: 14 + Math.min(count * 2, 10),
        color: "#fbbf24", // amber-400
      });

      links.push({ sourceId: rootId, targetId: catId });
      categoryIndex++;
    });

    // 3. Extract and position top keywords/tags (limit to the top 12 tag nodes for optimal mobile spacing)
    let tagIndex = 0;
    const sortedTags = Array.from(tagsMap.entries()).slice(0, 12);
    const totalTags = sortedTags.length;

    sortedTags.forEach(([tag, linkedCategories]) => {
      // Position tags on an outer orbit (radius = 125px)
      const angle = (tagIndex / (totalTags || 1)) * 2 * Math.PI + 0.3; // slightly offset from categories
      const radius = 130;
      const x = 180 + radius * Math.cos(angle);
      const y = 180 + radius * Math.sin(angle);
      const tagId = `tag_${tag}`;

      nodes.push({
        id: tagId,
        label: `#${tag}`,
        type: "tag",
        x,
        y,
        size: 11,
        color: "#a78bfa", // violet-400
      });

      // Link tags to their associated categories or root
      if (linkedCategories.length > 0) {
        linkedCategories.forEach((cat) => {
          links.push({ sourceId: `cat_${cat}`, targetId: tagId });
        });
      } else {
        links.push({ sourceId: rootId, targetId: tagId });
      }

      tagIndex++;
    });

    return { nodes, links };
  }, [visibleIdeas]);

  // Find ideas filtered by selected node
  const filteredIdeasByNode = useMemo(() => {
    if (!selectedNodeId) return [];
    if (selectedNodeId === "root_palace") return visibleIdeas;

    if (selectedNodeId.startsWith("cat_")) {
      const categoryName = selectedNodeId.replace("cat_", "");
      return visibleIdeas.filter((i) => i.category === categoryName);
    }

    if (selectedNodeId.startsWith("tag_")) {
      const tagName = selectedNodeId.replace("tag_", "");
      return visibleIdeas.filter((i) => i.tags.some((t) => t.toLowerCase().trim() === tagName));
    }

    return [];
  }, [selectedNodeId, visibleIdeas]);

  // Find currently selected node labels
  const selectedNodeLabel = useMemo(() => {
    const found = graphData.nodes.find((n) => n.id === selectedNodeId);
    return found ? found.label : "Central Stream";
  }, [selectedNodeId, graphData.nodes]);

  return (
    <div className="flex flex-col gap-4 py-2">
      <div className="text-center mb-1">
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-100 flex items-center justify-center gap-2">
          <Layers className="h-5 w-5 text-purple-400" />
          Mind Palace Map
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          Interactive semantic connection graph representing categories and keywords.
        </p>
      </div>

      {ideas.length === 0 ? (
        <div className="bg-slate-800/20 border border-slate-800 rounded-2xl p-8 text-center text-slate-500 text-xs italic">
          No ideas currently stored. Create content, tags and categories to build your Mind Palace Map!
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          
          {/* Interactive Mind Map Box */}
          <div className="relative bg-slate-950/80 border border-slate-850 rounded-3xl p-3 flex flex-col items-center justify-center overflow-hidden aspect-square w-full shadow-inner">
            
            {/* Guide Hint overlay */}
            <div className="absolute top-3 left-4 text-[10px] text-slate-500 font-mono">
              TAP NODES TO FILTER THOUGHTS
            </div>

            {/* Show/Hide Completed Toggle */}
            <button
              onClick={() => setShowCompleted(!showCompleted)}
              className={`absolute bottom-3 left-4 flex items-center gap-1.5 text-[9px] uppercase font-mono px-2 py-1 rounded border transition ${
                showCompleted
                  ? "bg-teal-500/10 text-teal-400 border-teal-500/20"
                  : "bg-slate-900/50 text-slate-500 border-slate-800 hover:text-slate-450 hover:border-slate-700/50"
              }`}
            >
              <span>{showCompleted ? "Showing Completed" : "Hiding Completed"}</span>
            </button>

            {/* Back to stream button */}
            {selectedNodeId && (
              <button
                onClick={() => setSelectedNodeId(null)}
                className="absolute top-3 right-4 flex items-center gap-1.5 text-[10px] uppercase font-mono bg-teal-500/10 hover:bg-teal-500/20 text-teal-400 border border-teal-500/20 px-2 py-1 rounded transition"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Reset View</span>
              </button>
            )}

            {/* Main Interactive Map Canvas SVG */}
            <svg
              viewBox="0 0 360 360"
              className="w-full h-full max-w-[340px] max-h-[340px]"
            >
              {/* Draw connected links */}
              {graphData.links.map((link, idx) => {
                const source = graphData.nodes.find((n) => n.id === link.sourceId);
                const target = graphData.nodes.find((n) => n.id === link.targetId);

                if (!source || !target) return null;

                const isLinkHighlighted =
                  selectedNodeId === link.sourceId || selectedNodeId === link.targetId;

                return (
                  <line
                    key={idx}
                    x1={source.x}
                    y1={source.y}
                    x2={target.x}
                    y2={target.y}
                    stroke={isLinkHighlighted ? "#a78bfa" : "#334155"}
                    strokeWidth={isLinkHighlighted ? 1.5 : 0.8}
                    strokeDasharray={target.type === "tag" ? "2,2" : undefined}
                    className="transition-all duration-300"
                  />
                );
              })}

              {/* Draw interactive nodes capsules */}
              {graphData.nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const isMainStream = selectedNodeId === null && node.type === "root";

                return (
                  <g
                    key={node.id}
                    className="cursor-pointer group"
                    onClick={() => setSelectedNodeId(isSelected ? null : node.id)}
                  >
                    {/* Node shadow/glow effect */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.size + (isSelected || isMainStream ? 7 : 3)}
                      fill={node.color}
                      opacity={isSelected || isMainStream ? 0.3 : 0.08}
                      className="transition-all duration-300 hover:opacity-20 group-hover:scale-105"
                    />

                    {/* Primary node circle */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.size}
                      fill={node.color}
                      className={`transition-all duration-300 ${
                        isSelected ? "stroke-white stroke-2" : "stroke-slate-900 stroke-1"
                      }`}
                    />

                    {/* Visual indicators */}
                    <text
                      x={node.x}
                      y={node.y + 3}
                      fill="#0f172a"
                      fontSize="9px"
                      fontWeight="bold"
                      textAnchor="middle"
                      className="select-none pointer-events-none"
                    >
                      {node.type === "root" ? "CORE" : ""}
                    </text>

                    {/* Outer label texts offset */}
                    <text
                      x={node.x}
                      y={node.y + (node.type === "root" ? 18 : 15)}
                      fill={isSelected || isMainStream ? "#f1f5f9" : "#94a3b8"}
                      fontSize={node.type === "root" ? "10px" : "8px"}
                      fontWeight={node.type === "root" || isSelected ? "bold" : "normal"}
                      textAnchor="middle"
                      className="select-none pointer-events-none transition-all duration-200"
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Filtering Results lists */}
          <div className="flex flex-col gap-2 bg-slate-900/50 border border-slate-800/70 rounded-2xl p-4.5">
            <h3 className="text-xs font-mono text-slate-400 flex items-center justify-between mb-1">
              <span>EXPLORING {selectedNodeLabel.toUpperCase()}</span>
              <span>{filteredIdeasByNode.length || ideas.length} ITEMS</span>
            </h3>

            <div className="flex flex-col gap-2 max-h-[175px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
              {((selectedNodeId ? filteredIdeasByNode : ideas)).map((idea) => (
                <div
                  key={idea.id}
                  onClick={() => onSelectIdea(idea.id)}
                  className="bg-slate-800/35 hover:bg-slate-805 border border-slate-800/50 hover:border-slate-700/50 rounded-xl p-2.5 flex items-start gap-2.5 cursor-pointer transition"
                >
                  <FileText className="h-4.5 w-4.5 text-teal-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-semibold text-slate-150 truncate leading-tight">
                      {idea.title}
                    </h4>
                    <p className="text-[10px] text-slate-400 truncate mt-0.5">
                      {idea.summary}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="text-[8px] bg-slate-900 border border-slate-800 px-1.5 py-0.5 text-amber-400 font-mono rounded">
                      {idea.category}
                    </span>
                    {idea.weight && idea.weight > 1 && (
                      <span className="text-[7.5px] text-amber-300 bg-amber-400/10 border border-amber-400/20 px-1.5 py-0.5 font-mono rounded font-bold animate-pulse">
                        ×{idea.weight}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
