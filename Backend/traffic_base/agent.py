from collections import deque
from mesa.discrete_space import CellAgent, FixedAgent

# How much x and y change when moving in each road direction
DIRECTIONS = {
    "Up": (0, 1),
    "Down": (0, -1),
    "Left": (-1, 0),
    "Right": (1, 0),
}

# The direction that goes the other way
OPPOSITE = {
    "Up": "Down",
    "Down": "Up",
    "Left": "Right",
    "Right": "Left",
}

class Car(CellAgent):
    """
    Agent that drives from its starting point to a destination.
    """
    def __init__(self, model, cell, destination):
        """
        Creates a new car and plans its route.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
            destination: The cell the car wants to reach
        """
        super().__init__(model)
        self.cell = cell
        self.destination = destination
        # Cells the car still has to go through, in order
        self.path = self.find_path()
        # Direction the car is facing ("Up", "Down", "Left" or "Right"), used to turn its 3D model
        road = self.get_road(cell)
        self.heading = road.direction if road is not None else "Right"

    def get_road(self, cell):
        """Returns the Road agent in a cell, or None if there is no road."""
        for agent in cell.agents:
            if isinstance(agent, Road):
                return agent
        return None

    def has_car(self, cell):
        """Checks if there is already a car in a cell."""
        for agent in cell.agents:
            if isinstance(agent, Car):
                return True
        return False

    def is_red_light(self, cell):
        """Checks if a cell has a traffic light that is red."""
        for agent in cell.agents:
            if isinstance(agent, Traffic_Light) and not agent.state:
                return True
        return False

    def move_direction(self, from_cell, to_cell):
        """Returns the direction ("Up", "Down", "Left", "Right") from a cell to the cell next to it."""
        x1, y1 = from_cell.coordinate
        x2, y2 = to_cell.coordinate
        for direction, (dx, dy) in DIRECTIONS.items():
            if (x1 + dx, y1 + dy) == (x2, y2):
                return direction
        return None

    def can_move(self, from_cell, to_cell):
        """
        Checks if a car is allowed to go from one cell to the one next to it.
        - It can always enter its own destination.
        - It can enter a road if it moves in the direction of the road it is on
          (going straight) or in the direction of the new road (turning into it).
        - It can never drive against the direction of the new road.
        """
        if to_cell == self.destination:
            return True

        from_road = self.get_road(from_cell)
        to_road = self.get_road(to_cell)
        if from_road is None or to_road is None:
            return False

        # Direction of this move
        move = self.move_direction(from_cell, to_cell)
        if move is None:
            return False

        if move == OPPOSITE[to_road.direction]:
            return False
        return move == from_road.direction or move == to_road.direction

    def find_path(self):
        """
        Breadth-first search (BFS) from the current cell to the destination.
        Returns the list of cells to go through, or an empty list if there is no way.
        """
        start = self.cell
        # For every visited cell, remember the cell we came from
        came_from = {start: None}
        queue = deque([start])

        while queue:
            current = queue.popleft()
            if current == self.destination:
                break
            x, y = current.coordinate
            for dx, dy in DIRECTIONS.values():
                nx, ny = x + dx, y + dy
                if nx < 0 or nx >= self.model.width or ny < 0 or ny >= self.model.height:
                    continue
                neighbor = self.model.grid[(nx, ny)]
                if neighbor not in came_from and self.can_move(current, neighbor):
                    came_from[neighbor] = current
                    queue.append(neighbor)

        if self.destination not in came_from:
            return []

        # Walk back from the destination to build the path
        path = []
        cell = self.destination
        while cell != start:
            path.append(cell)
            cell = came_from[cell]
        path.reverse()
        return path

    def step(self):
        """
        Moves one cell along its path.
        It waits if the next cell has a car or a red light.
        When it reaches its destination, it leaves the simulation.
        """
        if not self.path:
            return

        next_cell = self.path[0]

        # Stop before a red light
        if self.is_red_light(next_cell):
            return
        # Don't crash into another car
        if self.has_car(next_cell):
            return

        self.heading = self.move_direction(self.cell, next_cell)
        self.cell = next_cell
        self.path.pop(0)

        # Arrived: the car is removed from the simulation
        if self.cell == self.destination:
            self.remove()

class Traffic_Light(FixedAgent):
    """
    Traffic light. Where the traffic lights are in the grid.
    """
    def __init__(self, model, cell, state = False, timeToChange = 10):
        """
        Creates a new Traffic light.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
            state: Whether the traffic light is green or red
            timeToChange: After how many step should the traffic light change color 
        """
        super().__init__(model)
        self.cell = cell
        self.state = state
        self.timeToChange = timeToChange

    def step(self):
        """ 
        To change the state (green or red) of the traffic light in case you consider the time to change of each traffic light.
        """
        if self.model.steps % self.timeToChange == 0:
            self.state = not self.state

class Destination(FixedAgent):
    """
    Destination agent. Where each car should go.
    """
    def __init__(self, model, cell):
        """
        Creates a new destination agent
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

class Obstacle(FixedAgent):
    """
    Obstacle agent. Just to add obstacles to the grid.
    """
    def __init__(self, model, cell):
        """
        Creates a new obstacle.
        
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

class Road(FixedAgent):
    """
    Road agent. Determines where the cars can move, and in which direction.
    """
    def __init__(self, model, cell, direction= "Left"):
        """
        Creates a new road.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.direction = direction