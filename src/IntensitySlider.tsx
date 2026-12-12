import {useRef, useState} from "react";
import {DEFAULT_STEP, MIN_STEP} from "./engine";

//Slider position (0 bottom, 1 top) to degrees between rays. Logarithmic, so every
//stretch of the slider multiplies the rays by about the same amount: 90 at the bottom, 3,600 at the top
const toStep   = (value: number) => DEFAULT_STEP * Math.pow(MIN_STEP / DEFAULT_STEP, value);
const toValue  = (step: number)  => Math.log(step / DEFAULT_STEP) / Math.log(MIN_STEP / DEFAULT_STEP);
const rayCount = (step: number)  => Math.round(360 / step);

const KEY_STEPS: Record<string, number> = {ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, PageUp: 0.2, PageDown: -0.2};

//A sun with few short rays at the bottom, one with many long rays at the top
const SunIcon = ({rays, inner, outer, core}: {rays: number, inner: number, outer: number, core: number}) => (
    <svg className = "intensity__icon" viewBox = "0 0 24 24" width = "22" height = "22" aria-hidden = "true">
        <circle cx = "12" cy = "12" r = {core} fill = "currentColor"/>
        {Array.from({length: rays}, (_, i) => {
            const angle = (i / rays) * Math.PI * 2;
            return (
                <line key = {i} stroke = "currentColor" strokeWidth = "1.6" strokeLinecap = "round"
                    x1 = {12 + Math.cos(angle) * inner} y1 = {12 + Math.sin(angle) * inner}
                    x2 = {12 + Math.cos(angle) * outer} y2 = {12 + Math.sin(angle) * outer}/>
            );
        })}
    </svg>
);

type Props = {
    initialStep: number,
    onChange: (step: number) => void
}

const IntensitySlider = ({initialStep, onChange}: Props) => {
    const [value, setValue]   = useState(() => toValue(initialStep));
    const [active, setActive] = useState(false);
    const trackRef   = useRef<HTMLDivElement>(null);
    const pointerRef = useRef<number | null>(null);

    const update = (next: number) => {
        const clamped = Math.min(1, Math.max(0, next));
        setValue(clamped);
        onChange(toStep(clamped));
    }

    //Anywhere on the slider counts: the icons sit past the ends of the track, so they pick the minimum and maximum
    const valueAt = (clientY: number) => {
        const rect = trackRef.current?.getBoundingClientRect();
        return rect ? (rect.bottom - clientY) / rect.height : value;
    }

    const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if(pointerRef.current !== null) return;
        pointerRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setActive(true);
        update(valueAt(e.clientY));
    }

    const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if(e.pointerId !== pointerRef.current) return;
        update(valueAt(e.clientY));
    }

    const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
        if(e.pointerId !== pointerRef.current) return;
        pointerRef.current = null;
        setActive(false);
    }

    const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if(e.key === "Home")     update(0);
        else if(e.key === "End") update(1);
        else if(e.key in KEY_STEPS) update(value + KEY_STEPS[e.key]);
        else return;
        e.preventDefault();
    }

    const rays = rayCount(toStep(value));

    return (
        <div
            className        = {`intensity${active ? " is-active" : ""}`}
            role             = "slider"
            tabIndex         = {0}
            aria-label       = "Light intensity"
            aria-orientation = "vertical"
            aria-valuemin    = {rayCount(DEFAULT_STEP)}
            aria-valuemax    = {rayCount(MIN_STEP)}
            aria-valuenow    = {rays}
            aria-valuetext   = {`${rays} rays`}
            onPointerDown    = {onPointerDown}
            onPointerMove    = {onPointerMove}
            onPointerUp      = {onPointerEnd}
            onPointerCancel  = {onPointerEnd}
            onKeyDown        = {onKeyDown}
        >
            <SunIcon rays = {12} inner = {6.5} outer = {10.5} core = {4}/>
            <div className = "intensity__track" ref = {trackRef}>
                <div className = "intensity__fill" style = {{height: `${value * 100}%`}}/>
                <div className = "intensity__knob" style = {{bottom: `${value * 100}%`}}>
                    <span className = "intensity__bubble">{rays.toLocaleString("en-US")} rays</span>
                </div>
            </div>
            <SunIcon rays = {4} inner = {5} outer = {7.5} core = {2.5}/>
        </div>
    );
}

export default IntensitySlider;
