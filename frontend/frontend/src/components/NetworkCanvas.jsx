import { useEffect, useRef } from 'react';

/**
 * NetworkCanvas
 *
 * Renders an animated network of nodes and connecting lines on a canvas. Nodes
 * move around and bounce off the edges of the canvas. Lines are drawn
 * between nodes that are close together. This component is used to create
 * a dynamic, tech‑inspired background for the landing page hero section.
 */
export default function NetworkCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let width = canvas.offsetWidth;
    let height = canvas.offsetHeight;
    let nodes = [];
    let animationId;

    // Initialise nodes with random positions and velocities
    const init = () => {
      width = canvas.offsetWidth;
      height = canvas.offsetHeight;
      canvas.width = width;
      canvas.height = height;
      nodes = [];
      const count = Math.round((width + height) / 80); // scale number of nodes with size
      for (let i = 0; i < count; i++) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.6,
          vy: (Math.random() - 0.5) * 0.6,
        });
      }
    };

    // Animation loop
    const animate = () => {
      ctx.clearRect(0, 0, width, height);
      // Update node positions and bounce off edges
      nodes.forEach((n) => {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x <= 0 || n.x >= width) n.vx *= -1;
        if (n.y <= 0 || n.y >= height) n.vy *= -1;
      });
      // Draw connections
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const threshold = 150;
          if (dist < threshold) {
            const alpha = 1 - dist / threshold;
            // Use a peacock/teal colour for the neuron network. The RGB values
            // correspond to tailwind's teal-400 (#14b8a6). Adjust the alpha
            // based on distance. A semi‑transparent stroke gives the network
            // a subtle appearance against the dark gradient background.
            ctx.strokeStyle = `rgba(20, 184, 166, ${alpha * 0.5})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.stroke();
          }
        }
      }
      // Draw nodes
      nodes.forEach((n) => {
        // Teal‑400 as the node colour to complement the peacock green theme.
        ctx.fillStyle = '#14b8a6';
        ctx.beginPath();
        ctx.arc(n.x, n.y, 2, 0, Math.PI * 2);
        ctx.fill();
      });
      animationId = requestAnimationFrame(animate);
    };

    init();
    animate();
    // Handle resize
    const handleResize = () => {
      init();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />;
}