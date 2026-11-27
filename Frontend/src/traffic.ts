/*
 * Drawing multiple objects to represent the agents from the Python server
 * Using the custom Object3D class.
 *
 * The scene shows colored cubes.
 *
 * Requires running the server from the TC2008B repo:
 * TC2008B/BaseProject/Backend/agents_server.py
 *
 * Gilberto Echeverria
 * 2026-09-04
 */


'use strict';

import * as twgl from 'twgl-base.js';
import GUI from 'lil-gui';
import { M4, V3, type Mat4, type Vec3 } from '../libs/3d-lib';
import { Scene } from '../libs/scene_multi_shader.js';
import { randomColor } from '../libs/color.ts';
import { Object3DProgram } from '../libs/object3d_multi_shader.ts';
import { Camera3D } from '../libs/camera3d.ts';
import { cubeFaceColors } from '../libs/shapes.ts';
import { ObjLoader } from '../libs/obj_loader.ts';

// Functions and arrays for the communication with the API
import { agents, obstacles, trafficLights, getTrafficLights,
         destinations, getDestinations, initAgentsModel,
         update, getAgents, getObstacles } from '../libs/api_connection.js';

// Define the shader code, using GLSL 3.00
import vsBasicGLSL from '../assets/shaders/vs_basic.glsl?raw';
import fsBasicGLSL from '../assets/shaders/fs_basic.glsl?raw';
import vsModelGLSL from '../assets/shaders/vs_model.glsl?raw';
import fsModelGLSL from '../assets/shaders/fs_model.glsl?raw';

// 3D models made in Blender (see assets/models/README.md)
import voltaroObj from '../assets/models/cars/car_voltaro.obj?raw';
import voltaroMtl from '../assets/models/cars/car_voltaro.mtl?raw';
import wheelObj from '../assets/models/cars/wheel_standard.obj?raw';
import wheelMtl from '../assets/models/cars/wheel_standard.mtl?raw';

// Number of cells on each side of the city map (intersection_city.txt is 15 x 15)
const CITY_SIZE = 15;
// Coordinate of the center of the city
const CITY_CENTER = (CITY_SIZE - 1) / 2;

// Width divided by height of public/city_background.jpg (3413 x 2000)
const BACKGROUND_RATIO = 3413 / 2000;
// Height of the background compared to the window (same as background-size in the CSS)
const BACKGROUND_HEIGHT = 1.6;
// Vertical position of the picture (in %) when the camera looks from the side.
// 50 = the middle of the picture (this one has no street level to line up).
const BACKGROUND_SIDE_VIEW = 50;
// Wheels of the Voltaro, from assets/models/cars/vehicles.json
// (x = forward, y = up, z = sideways, relative to the car)
const VOLTARO_WHEELS = [
    [0.27, 0.085, 0.19], [0.27, 0.085, -0.19],
    [-0.27, 0.085, 0.19], [-0.27, 0.085, -0.19],
];
const WHEEL_RADIUS = 0.085;

// How much the camera turns for each pixel the mouse moves
const MOUSE_SENSITIVITY = 0.25;

class APIConnectionScene extends Scene {

    // Variable for the scene settings
    settings = {
        // Speed in degrees
        rotationSpeed: {
            x: 10,
            y: 10,
            z: 10,
        },
        updateDelay: 1000,
    };

    // Duration of the animation in milliseconds
    camera: Camera3D;
    object: Object3DProgram;
    asphalt: Object3DProgram;
    elapsed: number = 0;
    // Milliseconds since the last car positions arrived (to slide the cars between cells)
    sinceUpdate: number = 0;
    // How much each car's wheels have turned (radians), by car id
    wheelSpin = new Map<string, number>();

    constructor(gl: WebGL2RenderingContext) {
        super(gl, {
            basic: {vs: vsBasicGLSL, fs: fsBasicGLSL},
            model: {vs: vsModelGLSL, fs: fsModelGLSL},
        });

        // Configure the camera for this scene
        this.camera = new Camera3D(
            0,              // ID
            25,             // Distance to target
            4,              // Azimut
            0.8,              // Elevation
            [0, 0, 10],
            [CITY_CENTER, 0, CITY_CENTER]); // Look at the center of the city
        // Make the camera respond to keyboard events
        this.camera.setupControls();
        // Also let the mouse move the camera
        this.setupMouseControls(gl.canvas as HTMLCanvasElement);

        // Create a base cube object to be replicated in the scene
        this.object = this.addObject('cube', 'basic', cubeFaceColors(0.5), randomColor());

        // Dark floor under the city, so the streets look like asphalt
        this.asphalt = this.duplicateObject('asphalt', 'cube', [0.25, 0.25, 0.27, 1]);
        this.asphalt.setPosition(CITY_CENTER, 0.45, CITY_CENTER);
        this.asphalt.transforms.s = {x: CITY_SIZE, y: 0.1, z: CITY_SIZE};

        // Models for the cars
        this.loadModel('voltaro', voltaroObj, voltaroMtl);
        this.loadModel('wheel', wheelObj, wheelMtl);
    }

    /*
     * Reads an OBJ model (and its MTL colors) and adds it to the scene with the 'model' shader.
     */
    loadModel(name: string, objText: string, mtlText: string): void {
        const loader = new ObjLoader();
        loader.loadMtl(mtlText);
        const arrays = loader.loadObj(objText);
        this.addObject(name, 'model', arrays, [1, 1, 1, 1]);
    }

    /*
     * Draws a model with a world matrix that is already built (used for the cars and wheels).
     */
    drawModel(name: string, world: Mat4, color: number[], viewProjectionMatrix: Mat4): void {
        this.drawObject(name, {
            u_world: world,
            u_worldViewProjection: M4.multiply(viewProjectionMatrix, world),
            u_worldInverseTransform: M4.transpose(M4.inverse(world)),
            u_diffuseColor: color,
        });
    }

    prepareObject(object: Object3DProgram, viewProjectionMatrix: Mat4): void {
        // Get the WebGL context and program info

        // Prepare the vector for translation and scale
        const v3_tra: Vec3 = object.posArray;
        const v3_sca: Vec3 = object.scaArray;

        // Create the individual transform matrices
        const scaMat: Mat4 = M4.scale(v3_sca);
        const rotXMat: Mat4 = M4.rotationX(object.transforms.rr.x);
        const rotYMat: Mat4 = M4.rotationY(object.transforms.rr.y);
        const rotZMat: Mat4 = M4.rotationZ(object.transforms.rr.z);
        const traMat: Mat4 = M4.translation(v3_tra);

        // Create the composite matrix with all transformations
        let transforms: Mat4 = M4.identity();
        transforms = M4.multiply(scaMat, transforms);
        transforms = M4.multiply(rotXMat, transforms);
        transforms = M4.multiply(rotYMat, transforms);
        transforms = M4.multiply(rotZMat, transforms);
        transforms = M4.multiply(traMat, transforms);

        // Apply the projection to the final matrix for the
        // World-View-Projection
        const wvpMat: Mat4 = M4.multiply(viewProjectionMatrix, transforms);

        // The matrix to be used for normal transformations
        const normalMat = M4.transpose(M4.inverse(transforms));

        let uniforms = {
            u_world: transforms,
            u_worldViewProjection: wvpMat,
            u_worldInverseTransform: normalMat,
            u_ambientColor: object.color,
            u_diffuseColor: object.color,
            u_specularColor: object.color,
            u_shininess: object.shininess,
        }

        this.drawObject('cube', uniforms);
    }

    // Function to do the actual display of the scene
    async render(deltaTime: number): Promise<number> {
        const { gl } = this;

        // Keep the canvas the same size as the window
        twgl.resizeCanvasToDisplaySize(gl.canvas as HTMLCanvasElement);
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);

        // Clear the canvas to transparent, so the background picture shows
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // Tell webgl to cull faces
        gl.enable(gl.CULL_FACE);
        gl.enable(gl.DEPTH_TEST);

        // Scene uniforms
        const globalUniforms = {
            u_viewWorldPosition: this.camera.posArray,
        }
        // Set the global uniforms for all the programs used
        for (const [_name, program] of this.programs) {
            gl.useProgram(program.program);
            twgl.setUniforms(program, globalUniforms);
        }

        // Check for camera keys and update the camera position
        this.camera.checkKeys();
        const viewProjectionMatrix = this.camera.setupViewProjection(gl);

        // Turn the background picture together with the camera
        this.updateBackground();

        this.prepareObject(this.asphalt, viewProjectionMatrix);
        this.renderObstacles(viewProjectionMatrix, deltaTime);
        this.renderCars(viewProjectionMatrix, deltaTime);
        this.renderTrafficLights(viewProjectionMatrix);
        this.renderDestinations(viewProjectionMatrix);

        // Update the scene after the elapsed duration
        this.sinceUpdate += deltaTime;
        if (this.elapsed >= this.settings.updateDelay) {
            this.elapsed = 0;
            await update(this, 'cube');
            // New positions arrived: the cars start sliding from their old cell
            this.sinceUpdate = 0;
        } else {
            this.elapsed += deltaTime;
        }

        return 0;
    }

    /*
     * Moves the background picture sideways when the camera turns.
     * One full turn of the camera moves the picture by its full width,
     * so it looks like the picture wraps around the city.
     */
    updateBackground(): void {
        const background = document.getElementById('background');
        if (!background) {
            return;
        }
        // Width of the picture on screen
        const pictureWidth = background.clientHeight * BACKGROUND_HEIGHT * BACKGROUND_RATIO;
        const offset = (this.camera.azimuth / (2 * Math.PI)) * pictureWidth;
        background.style.backgroundPositionX = `${offset}px`;

        // Looking from below shows the top of the picture (0%),
        // from the side shows BACKGROUND_SIDE_VIEW,
        // and from above shows the bottom of the picture (100%)
        const tilt = this.camera.elevation / this.camera.maxElevation;  // -1 to 1
        let percent;
        if (tilt < 0) {
            percent = BACKGROUND_SIDE_VIEW + BACKGROUND_SIDE_VIEW * tilt;
        } else {
            percent = BACKGROUND_SIDE_VIEW + (100 - BACKGROUND_SIDE_VIEW) * tilt;
        }
        background.style.backgroundPositionY = `${percent}%`;
    }

    /*
     * Drag with the mouse to turn the camera around the city,
     * and use the mouse wheel to zoom in and out.
     */
    setupMouseControls(canvas: HTMLCanvasElement): void {
        let dragging = false;

        canvas.addEventListener('mousedown', () => {
            dragging = true;
            canvas.style.cursor = 'grabbing';
        });

        window.addEventListener('mouseup', () => {
            dragging = false;
            canvas.style.cursor = 'grab';
        });

        window.addEventListener('mousemove', (event) => {
            if (dragging) {
                // Left/right turns around the city, up/down changes the height
                this.camera.rotate(-event.movementX * MOUSE_SENSITIVITY,
                                   event.movementY * MOUSE_SENSITIVITY);
            }
        });

        canvas.addEventListener('wheel', (event) => {
            event.preventDefault();
            this.camera.zoom(Math.sign(event.deltaY));
        }, { passive: false });
    }

    renderObstacles(
        viewProjectionMatrix: Mat4,
        deltaTime: number
    ): void {
        for (const object of obstacles) {
                this.prepareObject(object, viewProjectionMatrix);
        }

    }

    renderDestinations(viewProjectionMatrix: Mat4): void {
        for (const object of destinations) {
            this.prepareObject(object, viewProjectionMatrix);
        }
    }

    renderTrafficLights(viewProjectionMatrix: Mat4): void {
        for (const object of trafficLights) {
            this.prepareObject(object, viewProjectionMatrix);
        }
    }

    /*
     * Draws every car with the Voltaro model and its 4 wheels.
     * Each car slides from its old cell to its new one during updateDelay,
     * and its wheels turn according to the distance it travels.
     */
    renderCars(viewProjectionMatrix: Mat4, deltaTime: number): void {
        const delay = Math.max(this.settings.updateDelay, 1);
        // How far along the move we are: 0 = old cell, 1 = new cell
        const t = Math.min(this.sinceUpdate / delay, 1);

        for (const car of agents) {
            // (object3d_multi_shader.ts declares oldPosArray with the V3 class type,
            // but it holds a Vec3 like posArray)
            const oldPos = car.oldPosArray as unknown as Vec3;
            const newPos = car.posArray;
            const position = V3.create(
                oldPos[0] + (newPos[0] - oldPos[0]) * t,
                oldPos[1] + (newPos[1] - oldPos[1]) * t,
                oldPos[2] + (newPos[2] - oldPos[2]) * t);

            // Turn the wheels while the car is moving: angle = distance / radius
            const distance = V3.length(V3.subtract(newPos, oldPos));
            let spin = this.wheelSpin.get(car.id) ?? 0;
            if (t < 1 && distance > 0) {
                spin -= (distance * deltaTime / delay) / WHEEL_RADIUS;
            }
            this.wheelSpin.set(car.id, spin);

            // Car matrix: first turn it toward its heading, then move it to its position
            const carWorld = M4.multiply(M4.translation(position), M4.rotationY(car.transforms.rr.y));
            this.drawModel('voltaro', carWorld, car.color, viewProjectionMatrix);

            // Wheel matrix = car matrix x wheel position x wheel spin (around its axle, Z)
            for (const [x, y, z] of VOLTARO_WHEELS) {
                const local = M4.multiply(M4.translation(V3.create(x, y, z)), M4.rotationZ(spin));
                this.drawModel('wheel', M4.multiply(carWorld, local), car.color, viewProjectionMatrix);
            }
        }
    }

    renderAgents(
        viewProjectionMatrix: Mat4,
        deltaTime: number
    ): void {
        for (const object of agents) {
                this.prepareObject(object, viewProjectionMatrix);
        }

    }

    // Setup UI controls to transform the object
    setupUI() {
        const gui = new GUI();

        const animFolder = gui.addFolder('Animation:')

        animFolder.add( this.settings, 'updateDelay', 0, 2000)
    }
}

/*
 * Main function to initialize the WebGL context, create the scene, and set up the UI.
 */
async function main(): Promise<number> {
    const canvas = document.querySelector('canvas');
    if (!canvas) {
        throw new Error('No canvas element found in the document');
    }

    const gl = canvas.getContext('webgl2');
    if (!gl) {
        throw new Error('WebGL2 is not supported by this browser');
    }

    const scene = new APIConnectionScene(gl);

    // Initialize the agents model
    await initAgentsModel();

    // Get the agents and obstacles
    await getAgents(scene, 'cube');
    await getObstacles(scene, 'cube');
    await getTrafficLights(scene, 'cube');
    await getDestinations(scene, 'cube');

    scene.setupUI();
    scene.draw(0);

    return 0;
}

main()
