//Wikipedia Resource:
//https://en.wikipedia.org/wiki/Line%E2%80%93line_intersection

type point = {
    x: number,
    y: number
}

//A wall in fractions of the screen (0 to 1), so a map survives resizes and rotations
type wallLayout = {
    x1: number,
    y1: number,
    x2: number,
    y2: number
}

//-----------------------SETTINGS-----------------------//
export const DEFAULT_STEP = 4;      //Degrees between rays at rest
export const MIN_STEP     = 0.1;    //Densest: mouse held down, or the touch slider at the top
const MAX_PIXEL_RATIO     = 2;      //Sharp lines on high-DPI screens without paying for 3x ones
const BACKGROUND          = "#161616";
const LIGHT_CLEARANCE     = 30;     //A new random wall never passes closer than this to the light

//The map was designed on a 1900 x 1000 screen; its numbers are kept as fractions of that
const DESIGN_WIDTH  = 1900;
const DESIGN_HEIGHT = 1000;

export type RayCaster = {
    setLight: (x: number, y: number) => void,
    setStep:  (degrees: number) => void,
    getStep:  () => number,
    newMap:   () => void,
    resize:   () => void,
    destroy:  () => void
}

export const createRayCaster = (canvas: HTMLCanvasElement): RayCaster => {
    const context = canvas.getContext("2d");
    if(!context) throw new Error("Canvas 2D is not supported");
    const ctx: CanvasRenderingContext2D = context;

    //-----------------------VARIABLES-----------------------//
    let width      = 0;    //CSS pixels
    let height     = 0;
    let pixelRatio = 1;
    let lightX     = 0;
    let lightY     = 0;
    let lightDensity = DEFAULT_STEP;
    let layout: wallLayout[] | null = null;    //null: the default map, laid out for the screen's orientation
    let boundaries: boundary[] = [];
    let frame = 0;

    //-----------------------CLASSES-----------------------//
    class boundary{
        startingPoint: point
        endingPoint: point
        thickness:number

        constructor(x1:number, y1:number, x2:number, y2:number, thickness = 12){
            this.startingPoint = {x: x1, y: y1};
            this.endingPoint   = {x: x2, y: y2};
            this.thickness     = thickness;
        }

        draw(){
            ctx.beginPath();
            ctx.strokeStyle = "#FFF"
            ctx.moveTo(this.startingPoint.x, this.startingPoint.y);
            ctx.lineTo(this.endingPoint.x, this.endingPoint.y);
            ctx.lineWidth = this.thickness;
            ctx.stroke();
        }
    }

    class ray{
        startingPoint: point
        endingPoint: point
        angle: number
        length: number
        thickness: number
        isReflectingRay: boolean
        closestIntersection: {x:number, y:number, distance:number, wall:boundary} | null

        constructor(x: number, y: number, angle: number, thickness = 1, isReflectingRay = false){
            //To Prevent Ray From Starting Inside A Wall
            const deltaX = 6 * Math.cos(angle * (Math.PI / 180));
            const deltaY = 6 * Math.sin(angle * (Math.PI / 180));
            //Screen Diagonal: Long Enough To Leave The Screen From Anywhere
            this.length              = Math.hypot(width, height);
            this.startingPoint       = {x: x + deltaX, y: y - deltaY};
            this.angle               = angle;
            this.endingPoint         = {x: 0, y: 0};
            this.endingPoint.x       = this.startingPoint.x + Math.cos(this.angle * Math.PI / 180)*this.length;
            this.endingPoint.y       = this.startingPoint.y - Math.sin(this.angle * Math.PI / 180)*this.length;
            this.thickness           = thickness;
            this.isReflectingRay     = isReflectingRay;
            this.closestIntersection = null;
        }

        draw(){
            ctx.beginPath();
            ctx.moveTo(this.startingPoint.x, this.startingPoint.y);
            ctx.lineTo(this.endingPoint.x, this.endingPoint.y);
            ctx.lineWidth = this.thickness;
            ctx.stroke();
        }

        drawIntersect(IntersectX:number, IntersectY:number){
            this.endingPoint.x = IntersectX;
            this.endingPoint.y = IntersectY;
            this.draw();
        }

        update(lightXPos:number, lightYPos:number){
            if(!this.isReflectingRay){
                this.startingPoint.x = lightXPos;
                this.startingPoint.y = lightYPos;
                this.endingPoint.x = this.startingPoint.x + Math.cos(this.angle * Math.PI / 180)*this.length;
                this.endingPoint.y = this.startingPoint.y - Math.sin(this.angle * Math.PI / 180)*this.length;
            }
        }
    }

    //-----------------------CALCULATE INTERSECTIONS-----------------------//
    const getIntersectionPoint = (line1StartingPoint:point, line1EndingPoint:point, line2StartingPoint:point, line2EndingPoint:point) =>{
        const x1 = line1StartingPoint.x;
        const y1 = line1StartingPoint.y;
        const x2 = line1EndingPoint.x;
        const y2 = line1EndingPoint.y;
        const x3 = line2StartingPoint.x;
        const y3 = line2StartingPoint.y;
        const x4 = line2EndingPoint.x;
        const y4 = line2EndingPoint.y;

        const denom = (x1-x2) * (y3-y4) - (y1-y2) * (x3-x4);

        if(Math.abs(denom) < 1e-6) return null;  //If denom is very close to 0 then ray and wall are parallel.

        const t  = ((x1-x3) * (y3-y4) - (y1-y3) * (x3-x4)) / denom;
        const u  = ((x1-x3) * (y1-y2) - (y1-y3) * (x1-x2)) / denom;
        const Px = x1 + t * (x2-x1);
        const Py = y1 + t * (y2-y1);

        if(t > 0 && t < 1 && u > 0 && u < 1){
            return {x: Px, y: Py};
        }

        return null;
    }

    const getReflectAngle = (light:ray, wall:boundary) => {
        const x1 = light.startingPoint.x;
        const y1 = light.startingPoint.y;
        const x2 = light.endingPoint.x;
        const y2 = light.endingPoint.y;
        const x3 = wall.startingPoint.x;
        const y3 = wall.startingPoint.y;
        const x4 = wall.endingPoint.x;
        const y4 = wall.endingPoint.y;

        //Canvas y axis points down, so y differences are flipped to get counter-clockwise angles like the rays use
        const incidentAngle = Math.atan2(y1 - y2, x2 - x1) * (180 / Math.PI);
        const wallAngle     = Math.atan2(y3 - y4, x4 - x3) * (180 / Math.PI);

        //Mirroring the ray's direction across the wall (law of reflection)
        const reflectAngle  = 2 * wallAngle - incidentAngle;

        return ((reflectAngle % 360) + 360) % 360;
    }

    //-----------------------GET DISTANCE BETWEEN POINTS-----------------------//
    const getDistanceBetweenPoints = (x1:number, y1:number, x2:number, y2:number) => {
        return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
    }

    //Shortest distance from a point to a line segment
    const getDistanceToSegment = (px:number, py:number, x1:number, y1:number, x2:number, y2:number) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const lengthSquared = dx * dx + dy * dy;
        const t = lengthSquared ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared)) : 0;
        return getDistanceBetweenPoints(px, py, x1 + t * dx, y1 + t * dy);
    }

    //-----------------------CLEAR SCREEN-----------------------//
    const clearScreen = () =>{
        ctx.fillStyle = BACKGROUND;
        ctx.fillRect(0, 0, width, height);
    }

    //-----------------------EVERY RENDER-----------------------//
    const refresh = () => {
        clearScreen();

        for(const wall of boundaries){
            wall.draw();
        }
        ctx.strokeStyle = "#FFF";

        const rays: ray[]           = [];
        const reflectingRays: ray[] = [];

        //CREATING RAYS
        let j = 0;

        for(let i = 0; i < 360; i += lightDensity){
            rays.push(new ray(0, 0, i));
            rays[j].update(lightX, lightY);

            for(const wall of boundaries){
                const intersectionPoints = getIntersectionPoint(rays[j].startingPoint, rays[j].endingPoint, wall.startingPoint, wall.endingPoint);
                if(intersectionPoints){
                    const distanceToIntersection = getDistanceBetweenPoints(rays[j].startingPoint.x, rays[j].startingPoint.y, intersectionPoints.x, intersectionPoints.y);
                    if((rays[j].closestIntersection?.distance ?? Infinity) > distanceToIntersection){
                        rays[j].closestIntersection = {x: intersectionPoints.x, y: intersectionPoints.y, distance: distanceToIntersection, wall: wall};
                    }
                }
            }

            const hit = rays[j].closestIntersection;
            if(hit){
                const light = rays[j];
                light.drawIntersect(hit.x, hit.y);
                let reflectedLineThickness = light.thickness * .7;
                reflectedLineThickness = Number(reflectedLineThickness.toFixed(2));

                if(reflectedLineThickness > .05){
                    reflectingRays.push(new ray(hit.x, hit.y, getReflectAngle(light, hit.wall), reflectedLineThickness, true));
                }
            }else{
                rays[j].draw();
            }

            j++;
        }

        //CREATING REFLECTING RAYS
        for(let i = 0; i < reflectingRays.length; i++){
            reflectingRays[i].update(lightX, lightY);
            for(const wall of boundaries){
                const intersectionPoints = getIntersectionPoint(reflectingRays[i].startingPoint, reflectingRays[i].endingPoint, wall.startingPoint, wall.endingPoint);
                if(intersectionPoints){
                    const distanceToIntersection = getDistanceBetweenPoints(reflectingRays[i].startingPoint.x, reflectingRays[i].startingPoint.y, intersectionPoints.x, intersectionPoints.y);
                    if((reflectingRays[i].closestIntersection?.distance ?? Infinity) > distanceToIntersection){
                        reflectingRays[i].closestIntersection = {x: intersectionPoints.x, y: intersectionPoints.y, distance: distanceToIntersection, wall: wall};
                    }
                }
            }

            const hit = reflectingRays[i].closestIntersection;
            if(hit){
                const light = reflectingRays[i];
                light.drawIntersect(hit.x, hit.y);
                let reflectedLineThickness = light.thickness * .7;
                reflectedLineThickness = Number(reflectedLineThickness.toFixed(2));

                //No Infinite Reflections: The Ray Constructor Starts Each Reflection 6px Away From The Wall

                if(reflectedLineThickness > .05){
                    reflectingRays.push(new ray(hit.x, hit.y, getReflectAngle(light, hit.wall), reflectedLineThickness, true));
                }
            }else{
                reflectingRays[i].draw();
            }
        }
    }

    //At most one redraw per frame, however many pointer events arrive in it
    const requestRender = () => {
        if(frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            refresh();
        });
    }

    //-----------------------MAPS-----------------------//
    const isPortrait = () => height > width;

    //The same map turned on its side, for portrait screens
    const transpose = (wall: wallLayout): wallLayout => ({x1: wall.y1, y1: wall.x1, x2: wall.y2, y2: wall.x2});

    //Two upright walls at x 700 and 1200, y 200 to 800 on the 1900 x 1000 design
    const defaultLayout = (): wallLayout[] => {
        const walls = [
            {x1: 700  / DESIGN_WIDTH, y1: 200 / DESIGN_HEIGHT, x2: 700  / DESIGN_WIDTH, y2: 800 / DESIGN_HEIGHT},
            {x1: 1200 / DESIGN_WIDTH, y1: 200 / DESIGN_HEIGHT, x2: 1200 / DESIGN_WIDTH, y2: 800 / DESIGN_HEIGHT},
        ];
        return isPortrait() ? walls.map(transpose) : walls;
    }

    const layOutWalls = () => {
        boundaries = (layout ?? defaultLayout()).map((wall) => new boundary(wall.x1 * width, wall.y1 * height, wall.x2 * width, wall.y2 * height));
    }

    //Up to 200 x 600 on the 1900 x 1000 design, kept on-screen and clear of the light
    const randomWall = (): wallLayout => {
        let wall: wallLayout = {x1: 0, y1: 0, x2: 0, y2: 0};
        for(let attempt = 0; attempt < 20; attempt++){
            const dx = Math.random() * 200 / DESIGN_WIDTH;
            const dy = Math.random() * 600 / DESIGN_HEIGHT;
            const x  = Math.random() * (1 - dx);
            const y  = Math.random() * (1 - dy);

            wall = {x1: x, y1: y, x2: x + dx, y2: y + dy};
            if(isPortrait()) wall = transpose(wall);

            if(getDistanceToSegment(lightX, lightY, wall.x1 * width, wall.y1 * height, wall.x2 * width, wall.y2 * height) > LIGHT_CLEARANCE) break;
        }
        return wall;
    }

    //--------------RANDOM WALL GENERATION--------------//
    const newMap = () => {
        const boundaryCount = Math.floor(Math.random() * 4) + 1;
        layout = [];
        for(let i = 0; i < boundaryCount ; i++){
            layout.push(randomWall());
        }
        layOutWalls();
        requestRender();
    }

    //-----------------------CANVAS SIZE-----------------------//
    const resize = () => {
        const newWidth      = canvas.clientWidth  || window.innerWidth;
        const newHeight     = canvas.clientHeight || window.innerHeight;
        const newPixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        if(newWidth === width && newHeight === height && newPixelRatio === pixelRatio) return;

        //The light keeps its place relative to the screen; it starts in the middle
        if(width && height){
            lightX *= newWidth  / width;
            lightY *= newHeight / height;
        }else{
            lightX = newWidth  / 2;
            lightY = newHeight / 2;
        }

        width      = newWidth;
        height     = newHeight;
        pixelRatio = newPixelRatio;

        canvas.width  = Math.round(width  * pixelRatio);
        canvas.height = Math.round(height * pixelRatio);
        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        layOutWalls();
        refresh();  //Right away: resizing the canvas just blanked it
    }

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    window.addEventListener("resize", resize);

    return {
        setLight: (x, y) => {
            lightX = x;
            lightY = y;
            requestRender();
        },
        setStep: (degrees) => {
            lightDensity = Math.min(DEFAULT_STEP, Math.max(MIN_STEP, degrees));
            requestRender();
        },
        getStep: () => lightDensity,
        newMap,
        resize,
        destroy: () => {
            cancelAnimationFrame(frame);
            frame = 0;
            resizeObserver.disconnect();
            window.removeEventListener("resize", resize);
        },
    };
}
