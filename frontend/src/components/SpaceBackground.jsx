
import { useEffect, useRef } from "react";
import "../styles/SpaceBackground.css";

export default function SpaceBackground() {
  const canvasRef = useRef(null);
  const backgroundRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!canvas || !context) return;

    let animationFrame;
    let width = 0;
    let height = 0;
    let stars = [];
    let asteroids = [];

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const random = (min, max) =>
      Math.random() * (max - min) + min;

    function createCelestialObjects() {
      const starCount = Math.min(
        240,
        Math.floor((width * height) / 6000)
      );

      stars = Array.from({ length: starCount }, () => ({
        x: random(0, width),
        y: random(0, height),
        radius: random(0.35, 1.35),
        opacity: random(0.2, 0.8),
        twinkleSpeed: random(0.003, 0.015),
        phase: random(0, Math.PI * 2),
        depth: random(0.2, 1),
      }));

      asteroids = Array.from({ length: 11 }, () => ({
        x: random(0, width),
        y: random(0, height),
        radius: random(1.8, 4.5),
        speedX: random(-0.16, 0.16),
        speedY: random(0.05, 0.22),
        rotation: random(0, Math.PI * 2),
        rotationSpeed: random(-0.002, 0.002),
        opacity: random(0.18, 0.48),
        vertices: Array.from(
          { length: 8 },
          () => random(0.7, 1.25)
        ),
      }));
    }

    function resizeCanvas() {
        if (animationFrame) cancelAnimationFrame(animationFrame);
      const pixelRatio = Math.min(
        window.devicePixelRatio || 1,
        2
      );

      width = window.innerWidth;
      height = window.innerHeight;

      canvas.width = width * pixelRatio;
      canvas.height = height * pixelRatio;

      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      context.setTransform(
        pixelRatio,
        0,
        0,
        pixelRatio,
        0,
        0
      );

      createCelestialObjects();
      draw();
    }

    function drawStars(time = 0) {
      stars.forEach((star) => {
        const twinkle = reducedMotion
          ? 0.75
          : 0.55 +
            Math.sin(time * star.twinkleSpeed + star.phase) *
              0.3;

        context.beginPath();
        context.arc(
          star.x,
          star.y,
          star.radius,
          0,
          Math.PI * 2
        );

        context.fillStyle = `rgba(210, 224, 255, ${
          star.opacity * twinkle
        })`;

        context.fill();

        if (star.radius > 1.1) {
          context.beginPath();
          context.arc(
            star.x,
            star.y,
            star.radius * 2.5,
            0,
            Math.PI * 2
          );

          context.fillStyle = `rgba(135, 169, 255, ${
            star.opacity * twinkle * 0.1
          })`;

          context.fill();
        }

        if (!reducedMotion) {
          star.y -= star.depth * 0.018;

          if (star.y < 0) {
            star.y = height;
            star.x = random(0, width);
          }
        }
      });
    }

    function drawAsteroids() {
      asteroids.forEach((asteroid) => {
        context.save();
        context.translate(asteroid.x, asteroid.y);
        context.rotate(asteroid.rotation);

        context.beginPath();

        asteroid.vertices.forEach((scale, index) => {
          const angle =
            (index / asteroid.vertices.length) *
            Math.PI *
            2;

          const x = Math.cos(angle) * asteroid.radius * scale;
          const y = Math.sin(angle) * asteroid.radius * scale;

          if (index === 0) {
            context.moveTo(x, y);
          } else {
            context.lineTo(x, y);
          }
        });

        context.closePath();

        context.fillStyle = `rgba(105, 125, 160, ${asteroid.opacity})`;
        context.strokeStyle = `rgba(174, 192, 225, ${
          asteroid.opacity * 0.65
        })`;
        context.lineWidth = 0.65;

        context.fill();
        context.stroke();

        // A subtle highlight on each asteroid
        context.beginPath();
        context.arc(
          -asteroid.radius * 0.2,
          -asteroid.radius * 0.2,
          asteroid.radius * 0.22,
          0,
          Math.PI * 2
        );
        context.fillStyle = `rgba(220, 230, 255, ${
          asteroid.opacity * 0.35
        })`;
        context.fill();

        context.restore();

        if (!reducedMotion) {
          asteroid.x += asteroid.speedX;
          asteroid.y += asteroid.speedY;
          asteroid.rotation += asteroid.rotationSpeed;

          if (asteroid.y > height + 20) {
            asteroid.y = -20;
            asteroid.x = random(0, width);
          }

          if (asteroid.x < -20) asteroid.x = width + 20;
          if (asteroid.x > width + 20) asteroid.x = -20;
        }
      });
    }

    function draw(time = 0) {
      context.clearRect(0, 0, width, height);

      drawStars(time);
      drawAsteroids();

      if (!reducedMotion) {
        animationFrame = requestAnimationFrame(draw);
      }
    }

    function handlePointerMove(event) {
      const x = (event.clientX / width) * 100;
      const y = (event.clientY / height) * 100;

      backgroundRef.current?.style.setProperty(
        "--space-mouse-x",
        `${x}%`
      );

      backgroundRef.current?.style.setProperty(
        "--space-mouse-y",
        `${y}%`
      );
    }

    resizeCanvas();

    window.addEventListener("resize", resizeCanvas);
    window.addEventListener("pointermove", handlePointerMove);

    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", resizeCanvas);
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, []);

  return (
    <div
      className="joi-space-background"
      ref={backgroundRef}
      aria-hidden="true"
    >
      <div className="space-nebula space-nebula-one" />
      <div className="space-nebula space-nebula-two" />
      <div className="space-nebula space-nebula-three" />

      <div className="space-cosmic-glow" />

      <canvas
        ref={canvasRef}
        className="space-particle-canvas"
      />

      {/* Distant blue world */}
      <div className="space-planet space-planet-blue">
        <div className="planet-surface">
          <div className="planet-clouds" />
        </div>
        <div className="planet-atmosphere" />
      </div>

      {/* Ringed gas giant */}
      <div className="space-planet space-planet-saturn">
        <div className="saturn-ring saturn-ring-back" />
        <div className="planet-surface">
          <div className="saturn-bands" />
        </div>
        <div className="planet-atmosphere" />
        <div className="saturn-ring saturn-ring-front" />
      </div>

      {/* Small distant rocky moon */}
      <div className="space-planet space-planet-violet">
        <div className="planet-surface">
          <div className="moon-craters" />
        </div>
        <div className="planet-atmosphere" />
      </div>

      <div className="space-shooting-star" />
    </div>
  );
}
