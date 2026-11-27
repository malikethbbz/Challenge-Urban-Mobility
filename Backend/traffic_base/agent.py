from mesa.discrete_space import CellAgent, FixedAgent

# how much x and y are supposed to change when moving depending on each road direction
DIRECTIONS = {
    "Up": (0, 1),
    "Down": (0, -1),
    "Left": (-1, 0),
    "Right": (1, 0),
}

class Car(CellAgent):
    """
    Agent that moves randomly.
    """
    def __init__(self, model, cell):
        """
        Creates a new random agent.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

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

    def step(self):
        """
        Moves one cell in the direction of the road it is on.
        If the next cell has a car, it waits.
        """
        road = self.get_road(self.cell)
        if road is None:
            return

        dx, dy = DIRECTIONS[road.direction]
        x, y = self.cell.coordinate
        next_x = x + dx
        next_y = y + dy

        # Don't leave the grid
        if next_x < 0 or next_x >= self.model.width:
            return
        if next_y < 0 or next_y >= self.model.height:
            return

        next_cell = self.model.grid[(next_x, next_y)]

        # oNly move to a road, and only if it is free
        if self.get_road(next_cell) is not None and not self.has_car(next_cell):
            self.cell = next_cell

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
