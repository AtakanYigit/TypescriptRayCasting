import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {createRayCaster, DEFAULT_STEP, MIN_STEP, RayCaster} from "./engine";
import IntensitySlider from "./IntensitySlider";
import "./App.css";

const GITHUB_URL   = "https://github.com/AtakanYigit/TypescriptRayCasting";
const DRIFT_PERIOD = 12000; //ms for one loop of the idle light
const DRAG_LEARNED = 24;    //px a finger has to drag before the touch hints fold away

//Touch screens get the slider, the New map button and touch hints; the same test the portfolio uses
const useMediaQuery = (query: string) => {
    const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
    useEffect(() => {
        const mediaQuery = window.matchMedia(query);
        const onChange = () => setMatches(mediaQuery.matches);
        mediaQuery.addEventListener("change", onChange);
        onChange();
        return () => mediaQuery.removeEventListener("change", onChange);
    }, [query]);
    return matches;
}

const ShuffleIcon = () => (
    <svg viewBox = "0 0 24 24" width = "20" height = "20" fill = "none" stroke = "currentColor" strokeWidth = "2" strokeLinecap = "round" strokeLinejoin = "round" aria-hidden = "true">
        <path d = "M16 3h5v5"/>
        <path d = "M4 20 21 3"/>
        <path d = "M21 16v5h-5"/>
        <path d = "m15 15 6 6"/>
        <path d = "M4 4l5 5"/>
    </svg>
);

const ChevronIcon = () => (
    <svg className = "touchInfo__chevron" viewBox = "0 0 24 24" width = "18" height = "18" fill = "none" stroke = "currentColor" strokeWidth = "2.4" strokeLinecap = "round" strokeLinejoin = "round" aria-hidden = "true">
        <path d = "m6 15 6-6 6 6"/>
    </svg>
);

const App = () => {
    const canvasRef    = useRef<HTMLCanvasElement>(null);
    const engineRef    = useRef<RayCaster | null>(null);
    const stopDriftRef = useRef<(() => void) | null>(null);
    const isTouchUI    = useMediaQuery("(hover: none)");
    const [hintsOpen, setHintsOpen] = useState(true);

    useLayoutEffect(() => {
        const canvas = canvasRef.current;
        if(!canvas) return;
        const engine = createRayCaster(canvas);
        engineRef.current = engine;

        //-----------------------IDLE LIGHT-----------------------//
        //Until the first touch or mouse move the light circles between the default walls,
        //starting still at the centre and widening into its loop
        let driftFrame = 0;
        const driftStart = performance.now();
        const drift = (now: number) => {
            const elapsed = now - driftStart;
            const angle   = (elapsed / DRIFT_PERIOD) * Math.PI * 2;
            const ease    = Math.min(1, elapsed / 2000);
            const grow    = ease * ease * (3 - 2 * ease);
            const width   = canvas.clientWidth;
            const height  = canvas.clientHeight;
            const across  = Math.sin(angle) * 0.09 * Math.max(width, height) * grow;    //Between the walls
            const along   = -Math.cos(angle) * 0.2 * Math.min(width, height) * grow;    //Along them
            if(height > width) engine.setLight(width / 2 + along,  height / 2 + across);
            else               engine.setLight(width / 2 + across, height / 2 + along);
            driftFrame = requestAnimationFrame(drift);
        }
        const stopDrift = () => {
            cancelAnimationFrame(driftFrame);
            driftFrame = 0;
        }
        if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
            driftFrame = requestAnimationFrame(drift);
        }
        stopDriftRef.current = stopDrift;

        //-----------------------MOUSE (DENSITY) RAMP-----------------------//
        //Held down: a tenth of a degree closer every 20ms, down to MIN_STEP; released: back to DEFAULT_STEP
        let densityInterval: number | undefined;
        let mouseHeld = false;
        const rampTo = (target: number) => {
            clearInterval(densityInterval);
            densityInterval = window.setInterval(() => {
                const step = engine.getStep();
                if(step > target){
                    engine.setStep(Math.max(target, Math.round((step - 0.1) * 10) / 10));
                }else if(step < target){
                    engine.setStep(Math.min(target, Math.round((step + 0.1) * 10) / 10));
                }else{
                    clearInterval(densityInterval);
                }
            }, 20);
        }

        //-----------------------POINTER INPUT-----------------------//
        //Mouse: the light follows the cursor, holding a button adds rays.
        //Touch and pen: the light sits under the first finger and follows it.
        let touchId: number | null = null;
        let touchStartX = 0;
        let touchStartY = 0;
        let touchDragged = false;
        let hintsLearned = false;

        const moveLight = (e: PointerEvent) => {
            const rect = canvas.getBoundingClientRect();
            engine.setLight(e.clientX - rect.left, e.clientY - rect.top);
        }

        const onPointerDown = (e: PointerEvent) => {
            stopDrift();
            if(e.pointerType === "mouse"){
                moveLight(e);
                canvas.setPointerCapture(e.pointerId);
                mouseHeld = true;
                rampTo(MIN_STEP);
                return;
            }
            if(touchId !== null) return;
            touchId      = e.pointerId;
            touchStartX  = e.clientX;
            touchStartY  = e.clientY;
            touchDragged = false;
            canvas.setPointerCapture(e.pointerId);
            moveLight(e);
        }

        const onPointerMove = (e: PointerEvent) => {
            if(e.pointerType === "mouse"){
                stopDrift();
                moveLight(e);
                return;
            }
            if(e.pointerId !== touchId) return;
            moveLight(e);
            if(Math.hypot(e.clientX - touchStartX, e.clientY - touchStartY) > DRAG_LEARNED) touchDragged = true;
        }

        const onPointerEnd = (e: PointerEvent) => {
            if(e.pointerType === "mouse"){
                if(mouseHeld){
                    mouseHeld = false;
                    rampTo(DEFAULT_STEP);
                }
                return;
            }
            if(e.pointerId !== touchId) return;
            touchId = null;
            //They've dragged the light once: fold the hints down to the title
            if(touchDragged && !hintsLearned){
                hintsLearned = true;
                setHintsOpen(false);
            }
        }

        //--------------KEYBOARD (RANDOM WALL GENERATION)--------------//
        const onKeyDown = (e: KeyboardEvent) => {
            if(e.key !== " " && e.code !== "Space") return;
            //Space on a focused button or the slider belongs to that control
            if(e.target instanceof Element && e.target.closest("button, a, [role='slider']")) return;
            e.preventDefault();
            if(e.repeat) return;
            stopDrift();
            engine.newMap();
        }

        //Leaving the tab while the mouse is held would leave the rays stuck dense
        const onVisibilityChange = () => {
            if(document.hidden && mouseHeld){
                mouseHeld = false;
                clearInterval(densityInterval);
                engine.setStep(DEFAULT_STEP);
            }
        }

        const contextPrevent = (e: MouseEvent) => {
            e.preventDefault();
        }

        canvas.addEventListener("pointerdown",   onPointerDown);
        canvas.addEventListener("pointermove",   onPointerMove);
        canvas.addEventListener("pointerup",     onPointerEnd);
        canvas.addEventListener("pointercancel", onPointerEnd);
        window.addEventListener("keydown",       onKeyDown);
        window.addEventListener("contextmenu",   contextPrevent);
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => {
            stopDrift();
            clearInterval(densityInterval);
            canvas.removeEventListener("pointerdown",   onPointerDown);
            canvas.removeEventListener("pointermove",   onPointerMove);
            canvas.removeEventListener("pointerup",     onPointerEnd);
            canvas.removeEventListener("pointercancel", onPointerEnd);
            window.removeEventListener("keydown",       onKeyDown);
            window.removeEventListener("contextmenu",   contextPrevent);
            document.removeEventListener("visibilitychange", onVisibilityChange);
            engine.destroy();
            engineRef.current = null;
        }
    }, []);

    const newMap = () => {
        stopDriftRef.current?.();
        engineRef.current?.newMap();
        navigator.vibrate?.(10);
    }

    const setStep = (step: number) => {
        engineRef.current?.setStep(step);
    }

    return (
        <>
            <canvas id = "canvas" ref = {canvasRef}></canvas>
            {isTouchUI ? (
                <>
                    <IntensitySlider initialStep = {engineRef.current?.getStep() ?? DEFAULT_STEP} onChange = {setStep}/>
                    <div className = "touchDock">
                        <div className = {`touchInfo${hintsOpen ? " is-open" : ""}`}>
                            <div className = "touchInfo__card" id = "touch-hints" aria-hidden = {!hintsOpen}>
                                <div className = "touchInfo__cardInner">
                                    <div className = "touchInfo__hints">
                                        <p>Drag to move the light</p>
                                        <p>Slide for more rays</p>
                                        <p>Tap New map for random walls</p>
                                        <a className = "touchInfo__credit" href = {GITHUB_URL} tabIndex = {hintsOpen ? 0 : -1}>by Atakan Yiğit Çengeloğlu</a>
                                    </div>
                                </div>
                            </div>
                            <button className = "touchInfo__toggle" type = "button" aria-expanded = {hintsOpen} aria-controls = "touch-hints" onClick = {() => setHintsOpen((open) => !open)}>
                                2D Ray Casting
                                <ChevronIcon/>
                            </button>
                        </div>
                        <button className = "newMapButton" type = "button" onClick = {newMap}>
                            <ShuffleIcon/>
                            New map
                        </button>
                    </div>
                </>
            ) : (
                <div className = "infoBox">
                    <h1>2D Ray Casting <span>- by <a href = {GITHUB_URL}>Atakan Yiğit Çengeloğlu</a></span></h1>
                    <div className = "infos">
                        <p>Hold Mouse Button to Increase Density</p>
                        <p>Press Space to Generate Random Map</p>
                    </div>
                </div>
            )}
        </>
    );
}

export default App;
